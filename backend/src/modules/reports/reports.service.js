import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { resolveId } from '../../shared/ids.js';
import { paginationArgs, orderBy } from '../../shared/pagination.js';
import { audit } from '../../shared/audit.js';
import { publishDomainEvent, DOMAIN_EVENTS } from '../../shared/domainEvents.js';
import { estCleStockageConforme } from '../../shared/storageKeys.js';
import { utilisateursBloquesPar } from '../../shared/userBlocks.js';
import { motifAdmisPourSujet, normaliserMotifMessage } from './reportReasons.js';
import { STATUTS_CLOS, evaluerTransitionMessage } from './reportLifecycle.js';

/** Signalements et modération (V1 §5.12, MKT-05 pour la suite ; P-02 pour les messages). */

/** Sujet des signalements de messages (DC-B8). */
export const SUJET_MESSAGE = 'MESSAGE';
/** R-5 / DN-4.7 — nombre maximal de messages précédents dans le contexte. */
export const CONTEXTE_MAX = 5;
/** DN-4.6 — type d'agrégat des événements de signalement. */
export const AGREGAT_SIGNALEMENT = 'report';

const ROLES_LECTURE_JUSTIFICATION = ['ADMIN', 'SUPER_ADMIN'];

const rolesDe = (req) => req.tenant?.effectiveRoles ?? req.user?.roles ?? [];

const erreurMetier = (statut, message, code, field = null) =>
  new ApiError(statut, message, {
    code: statut === 422 ? 'VALIDATION_ERROR' : statut === 409 ? 'CONFLICT' : statut === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
    errors: [{ field: field ?? 'status', code }],
  });

/** Vue « file de modération » : jamais la preuve (consultation auditée à part, DN-4.7). */
const vueFile = ({ evidence: _evidence, ...report }) => report;

export const create = async (payload, req) => {
  // P02-MOD-03 (QC-7) — FAKE_PROFILE réservé aux signalements de profil.
  if (!motifAdmisPourSujet(payload.reason, payload.subjectType)) {
    throw erreurMetier(422, 'Motif non admis pour ce type de signalement', 'FAKE_PROFILE_NOT_ALLOWED', 'reason');
  }
  // Audit M3 (2026-12-02) — signalement et trace d'audit atomiques.
  return prisma.$transaction(async (tx) => {
    const report = await tx.report.create({
      data: {
        id: resolveId(),
        reporterId: req.user.id,
        subjectType: payload.subjectType,
        subjectId: payload.subjectId,
        reason: payload.reason,
        details: payload.details ?? null,
      },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'report.create',
      resource: 'reports',
      resourceId: report.id,
      req,
      newValue: { subjectType: payload.subjectType, subjectId: payload.subjectId, reason: payload.reason },
    });

    return report;
  });
};

/**
 * DC-B3 / R-7 / QC-18 — instantané du message, limité au nécessaire
 * (format proposé au cadrage § 4.2 ; contrat relu en P02-PRE-03).
 * Pièces jointes : clés de stockage INTERNES seulement ; une référence externe
 * n'est jamais copiée, elle est comptée et signalée dans l'audit (anomalie).
 */
export const instantaneMessage = (message, maintenant = new Date()) => {
  const pieces = message.attachments ?? [];
  const internes = pieces.filter((cle) => estCleStockageConforme(cle));
  return {
    evidence: {
      messageId: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      senderOrgId: message.senderOrgId,
      body: message.body,
      attachments: internes,
      sentAt: message.createdAt,
      capturedAt: maintenant,
    },
    externesExclues: pieces.length - internes.length,
  };
};

/**
 * P02-MOD-02 — signalement d'un message (`POST /messaging/messages/:id/report`,
 * `messages.write`, DC-B8). Contrôles, dans l'ordre :
 *  - message et conversation de l'organisation active (404 sinon) ;
 *  - PV : message invisible pour le déclarant → 404 (INV-14) ;
 *  - son propre message → 422 (QC-12) ;
 *  - motif normalisé (D-5, Q-6) → 422 si impossible, jamais OTHER par défaut ;
 *  - un seul signalement ouvert par déclarant et par message (DN-5, index
 *    partiel) : le doublon renvoie le signalement existant, `replayed: true`.
 * Transaction : Report + preuve + audit + événement `report.created`.
 */
export const reportMessage = async (messageId, { reason, details, appVersion }, req) => {
  const message = await prisma.message.findUnique({ where: { id: messageId } });
  if (!message) throw ApiError.notFound('Message introuvable');

  const conversation = await prisma.conversation.findUnique({ where: { id: message.conversationId } });
  if (!conversation || !conversation.participantOrgIds.includes(req.tenant.organizationId)) {
    throw ApiError.notFound('Message introuvable');
  }

  // INV-14 — PV (i) : le déclarant bloque l'expéditeur → message invisible → 404.
  if ((await utilisateursBloquesPar(req.user.id)).includes(message.senderId)) {
    throw ApiError.notFound('Message introuvable');
  }

  if (message.senderId === req.user.id) {
    throw erreurMetier(422, 'Tu ne peux pas signaler ton propre message', 'OWN_MESSAGE', 'messageId');
  }

  const motif = normaliserMotifMessage(reason);
  if (!motif.ok) throw erreurMetier(422, 'Motif de signalement non reconnu', motif.code, 'reason');

  const reponse = (report, replayed) => ({
    reported: true,
    reportId: report.id,
    messageId,
    conversationId: message.conversationId,
    retention: 'Message conservé pour analyse de la modération.',
    replayed,
  });

  const existant = () => prisma.report.findFirst({
    where: {
      reporterId: req.user.id,
      subjectType: SUJET_MESSAGE,
      subjectId: messageId,
      status: { in: ['OPEN', 'REVIEWING', 'ESCALATED'] },
    },
  });

  const deja = await existant();
  if (deja) return reponse(deja, true);

  const { evidence, externesExclues } = instantaneMessage(message);
  // Ancien format : le texte d'origine est gardé tel quel dans `details` (compatibilité D-5).
  const detailsRetenus = details ?? (motif.legacy ? String(reason).trim() : null);

  try {
    const report = await prisma.$transaction(async (tx) => {
      const cree = await tx.report.create({
        data: {
          id: resolveId(),
          reporterId: req.user.id,
          subjectType: SUJET_MESSAGE,
          subjectId: messageId,
          reason: motif.reason,
          details: detailsRetenus,
          evidence,
        },
      });
      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'report.create',
        resource: 'reports',
        resourceId: cree.id,
        req,
        newValue: {
          subjectType: SUJET_MESSAGE,
          subjectId: messageId,
          reason: motif.reason,
          ...(motif.legacy ? { legacyReasonFormat: true } : {}),
          ...(appVersion ? { appVersion } : {}),
          ...(externesExclues > 0 ? { externalAttachmentsExcluded: externesExclues } : {}),
        },
      });
      await publishDomainEvent({
        db: tx,
        type: DOMAIN_EVENTS.REPORT_CREATED,
        aggregateType: AGREGAT_SIGNALEMENT,
        aggregateId: cree.id,
        payload: {},
      });
      return cree;
    });
    return reponse(report, false);
  } catch (erreur) {
    // Course perdue sur l'index partiel (DN-5) : l'autre requête a créé le signalement.
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
      const gagnant = await existant();
      if (gagnant) return reponse(gagnant, true);
    }
    throw erreur;
  }
};

export const listForModeration = async (query) => {
  const { page, limit, sort, order, status, subjectType } = query;

  const where = {
    ...(status ? { status } : { status: 'OPEN' }),
    ...(subjectType ? { subjectType } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.report.findMany({
      where,
      ...paginationArgs({ page, limit }),
      orderBy: orderBy(sort, order, ['createdAt']),
    }),
    prisma.report.count({ where }),
  ]);

  return { items: items.map(vueFile), total, page, limit };
};

/**
 * DN-11 — justifications (transmission, retour d'escalade) lues dans AuditLog :
 * réservées au modérateur responsable, à ADMIN et à SUPER_ADMIN.
 */
const peutLireJustifications = (report, req) =>
  report.moderatorId === req.user.id || rolesDe(req).some((r) => ROLES_LECTURE_JUSTIFICATION.includes(r));

const justificationsDe = async (reportId, db) => {
  const traces = await db.auditLog.findMany({
    where: { action: 'report.review', resource: 'reports', resourceId: reportId },
    orderBy: { createdAt: 'asc' },
    select: { actorId: true, createdAt: true, oldValue: true, newValue: true },
  });
  return traces
    .filter((t) => t.newValue && typeof t.newValue === 'object' && t.newValue.justification)
    .map((t) => ({
      from: t.oldValue?.status ?? null,
      to: t.newValue.status ?? null,
      justification: t.newValue.justification,
      actorId: t.actorId,
      at: t.createdAt,
    }));
};

/**
 * DN-4.7 / DC-B2 — détail d'un signalement, preuve comprise. Chaque
 * consultation est tracée `evidence.view` dans la même transaction que la
 * lecture : sans trace, pas de réponse (Q-12).
 */
export const getForModeration = async (id, req) =>
  prisma.$transaction(async (tx) => {
    const report = await tx.report.findUnique({ where: { id } });
    if (!report) throw ApiError.notFound('Signalement introuvable');
    const lireJustifications = peutLireJustifications(report, req);
    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'evidence.view',
      resource: 'reports',
      resourceId: id,
      req,
      newValue: { justificationsIncluded: lireJustifications },
    });
    return {
      ...report,
      ...(lireJustifications ? { justifications: await justificationsDe(id, tx) } : {}),
    };
  });

/**
 * DN-4.7 / R-5 / QC-10 — contexte À LA DEMANDE : au plus 5 messages qui
 * précèdent le message signalé, jamais les suivants ; trace `report.context.view`.
 */
export const getContext = async (id, req) =>
  prisma.$transaction(async (tx) => {
    const report = await tx.report.findUnique({ where: { id } });
    if (!report || report.subjectType !== SUJET_MESSAGE) throw ApiError.notFound('Signalement introuvable');

    const message = await tx.message.findUnique({ where: { id: report.subjectId } });
    const conversationId = message?.conversationId ?? report.evidence?.conversationId ?? null;
    const avant = message?.createdAt ?? (report.evidence?.sentAt ? new Date(report.evidence.sentAt) : null);

    const precedents = conversationId && avant
      ? await tx.message.findMany({
        where: { conversationId, createdAt: { lt: avant } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: CONTEXTE_MAX,
        select: {
          id: true, senderId: true, senderOrgId: true, body: true, attachments: true, createdAt: true,
        },
      })
      : [];

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'report.context.view',
      resource: 'reports',
      resourceId: id,
      req,
      newValue: { messages: precedents.length },
    });

    return {
      reportId: id,
      messageId: report.subjectId,
      conversationId,
      messages: precedents.reverse().map((m) => ({
        ...m,
        attachments: (m.attachments ?? []).filter((cle) => estCleStockageConforme(cle)),
      })),
    };
  });

/**
 * DN-4.8 / DN-10 / P02-MOD-06 — « Mes signalements » : propres signalements
 * seulement, sans décision, modérateur ni preuve (DC-B6 : aucune sanction).
 */
export const listMine = async ({ page, limit }, req) => {
  const where = { reporterId: req.user.id };
  const [items, total] = await Promise.all([
    prisma.report.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...paginationArgs({ page, limit }),
      select: {
        id: true, subjectType: true, subjectId: true, reason: true, status: true, createdAt: true, updatedAt: true,
      },
    }),
    prisma.report.count({ where }),
  ]);
  return { items, total, page, limit };
};

/** Cycle historique (sujets autres que MESSAGE) : INCHANGÉ. */
const reviewHistorique = async (report, { status, decision }, req) => {
  if (status === 'ESCALATED') {
    throw erreurMetier(409, 'Transition non autorisée pour ce signalement', 'TRANSITION_NOT_ALLOWED');
  }
  /*
   * Audit M3 (2026-12-02) — décision CONDITIONNELLE (signalement encore
   * ouvert) et audit dans la même transaction : deux modérateurs simultanés ne
   * peuvent plus clore deux fois le même signalement.
   */
  return prisma.$transaction(async (tx) => {
    const decisionPrise = await tx.report.updateMany({
      where: { id: report.id, status: { notIn: ['RESOLVED', 'REJECTED'] } },
      data: {
        status,
        decision: decision ?? null,
        moderatorId: req.user.id,
        decidedAt: status === 'REVIEWING' ? null : new Date(),
      },
    });
    if (decisionPrise.count !== 1) throw ApiError.conflict('Ce signalement est déjà clos');
    const updated = await tx.report.findUnique({ where: { id: report.id } });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'report.review',
      resource: 'reports',
      resourceId: report.id,
      req,
      oldValue: { status: report.status },
      newValue: { status, decision: decision ?? null },
    });

    return updated;
  });
};

/**
 * P02-MOD-04 — cycle MESSAGE (§ 4.6). Mise à jour conditionnelle sur l'état
 * de départ (concurrence), audit `report.review` (justification et
 * réaffectation tracées, DN-7, DN-11) et événement `report.status_changed`
 * ({ from, to }, DN-4.6) dans la même transaction.
 *
 * SUSPENDU (P02-NOT-03) : la notification du déclarant à la clôture (DC-B6,
 * clé `report:<id>:<statut>`) attend le nom de son type (P02-PRE-03).
 */
const reviewMessage = async (report, { status, decision, justification }, req) => {
  const verdict = evaluerTransitionMessage({
    de: report.status, vers: status, roles: rolesDe(req), decision, justification,
  });
  if (!verdict.ok) {
    const messages = {
      TRANSITION_NOT_ALLOWED: 'Transition non autorisée pour ce signalement',
      ROLE_NOT_ALLOWED: 'Seul un administrateur peut traiter un signalement transmis',
      DECISION_REQUIRED: 'Une décision d’au moins 3 caractères est requise',
      JUSTIFICATION_REQUIRED: 'Une justification d’au moins 10 caractères est requise',
    };
    throw erreurMetier(verdict.statut, messages[verdict.code], verdict.code,
      verdict.code === 'DECISION_REQUIRED' ? 'decision' : verdict.code === 'JUSTIFICATION_REQUIRED' ? 'justification' : 'status');
  }
  const { regle } = verdict;
  const clos = STATUTS_CLOS.includes(status);
  const maintenant = new Date();

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.report.updateMany({
      where: { id: report.id, status: report.status, updatedAt: report.updatedAt },
      data: {
        status,
        ...(regle.moderateur === 'acteur' ? { moderatorId: req.user.id } : {}),
        // DN-7 : décision gardée à la réaffectation ; écrite à la clôture.
        ...(clos ? { decision: String(decision).trim(), decidedAt: maintenant } : {}),
      },
    });
    if (count !== 1) throw ApiError.conflict('Le signalement a changé entre-temps');
    const updated = await tx.report.findUnique({ where: { id: report.id } });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'report.review',
      resource: 'reports',
      resourceId: report.id,
      req,
      oldValue: { status: report.status, moderatorId: report.moderatorId ?? null },
      newValue: {
        status,
        moderatorId: updated.moderatorId ?? null,
        ...(clos ? { decision: String(decision).trim() } : {}),
        ...(regle.exige === 'justification' ? { justification: String(justification).trim() } : {}),
        ...(regle.reaffectation ? { reassigned: true } : {}),
      },
    });

    if (report.status !== status) {
      await publishDomainEvent({
        db: tx,
        type: DOMAIN_EVENTS.REPORT_STATUS_CHANGED,
        aggregateType: AGREGAT_SIGNALEMENT,
        aggregateId: report.id,
        actorId: req.user.id,
        payload: { from: report.status, to: status },
      });
    }

    return updated;
  });
};

export const review = async (id, payload, req) => {
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report) throw ApiError.notFound('Signalement introuvable');
  if (report.subjectType === SUJET_MESSAGE) return vueFile(await reviewMessage(report, payload, req));
  if (report.status === 'RESOLVED' || report.status === 'REJECTED') {
    throw ApiError.conflict('Ce signalement est déjà clos');
  }
  return vueFile(await reviewHistorique(report, payload, req));
};
