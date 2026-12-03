/**
 * Exigences CDC couvertes : COOP-01, COOP-02, COOP-03, COOP-04, COOP-05.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { assertOwnership } from '../../middleware/tenant.js';
import { paginationArgs, orderBy, textFilter } from '../../shared/pagination.js';
import { audit } from '../../shared/audit.js';

/**
 * COOP-01 → COOP-05.
 * Règle centrale (COOP-05 / §3.3) : le membre garde la propriété de ses données.
 * La coopérative n'accède qu'aux données explicitement autorisées via
 * `consentScopes` (profile, plots, productions, soil).
 */

const assertCooperative = async (cooperativeId, organizationId) => {
  const cooperative = await prisma.cooperative.findUnique({
    where: { id: cooperativeId },
    include: { organization: true },
  });
  if (!cooperative || cooperative.deletedAt) throw ApiError.notFound('Coopérative introuvable');
  // Seule l'organisation propriétaire (tenant) peut administrer la coopérative
  if (cooperative.organizationId !== organizationId) throw ApiError.notFound('Coopérative introuvable');
  return cooperative;
};

export const getCurrent = async (req) => {
  const organizationId = req.tenant.organizationId;

  const cooperative = await prisma.cooperative.findUnique({
    where: { organizationId },
    include: {
      organization: true,
      _count: { select: { members: true } },
    },
  });

  if (!cooperative) throw ApiError.notFound('Aucune coopérative pour cette organisation');
  return cooperative;
};

export const membershipsForCurrentUser = async (req) => {
  const memberships = await prisma.cooperativeMember.findMany({
    where: { memberUserId: req.user.id },
    orderBy: { updatedAt: 'desc' },
  });
  if (memberships.length === 0) return [];

  const cooperatives = await prisma.cooperative.findMany({
    where: { id: { in: [...new Set(memberships.map((membership) => membership.cooperativeId))] }, deletedAt: null },
    select: { id: true, organizationId: true },
  });
  const organizations = cooperatives.length
    ? await prisma.organization.findMany({
        where: { id: { in: [...new Set(cooperatives.map((cooperative) => cooperative.organizationId))] }, deletedAt: null },
        select: { id: true, name: true, slug: true, countryCode: true, province: true },
      })
    : [];
  const cooperativeById = new Map(cooperatives.map((cooperative) => [cooperative.id, cooperative]));
  const organizationById = new Map(organizations.map((organization) => [organization.id, organization]));

  return memberships.flatMap((membership) => {
    const cooperative = cooperativeById.get(membership.cooperativeId);
    const organization = cooperative ? organizationById.get(cooperative.organizationId) : null;
    if (!cooperative || !organization) return [];
    return [{
      id: membership.id,
      status: membership.status,
      joinedAt: membership.joinedAt,
      consentScopes: membership.consentScopes,
      cooperative: {
        id: cooperative.id,
        organizationId: cooperative.organizationId,
        organization,
      },
    }];
  });
};

/** Champs modifiables par `PATCH /cooperatives/current`. */
const CHAMPS_COOPERATIVE = ['legalStatus', 'foundedYear', 'description', 'province', 'territory'];

export const updateCurrent = async (payload, req) => {
  const cooperative = await assertCooperative(
    (await getCurrent(req)).id,
    req.tenant.organizationId,
  );

  // M-03 : `payload` est validé par `updateCooperativeSchema` (strict, borné).
  // Seuls les champs dont la valeur CHANGE sont écrits et audités (avant / après).
  const modifies = CHAMPS_COOPERATIVE.filter(
    (champ) => payload[champ] !== undefined && payload[champ] !== cooperative[champ],
  );
  if (modifies.length === 0) return cooperative;
  const avant = Object.fromEntries(modifies.map((champ) => [champ, cooperative[champ] ?? null]));
  const apres = Object.fromEntries(modifies.map((champ) => [champ, payload[champ]]));

  // Audit M3 (2026-12-02) — modification et trace d'audit atomiques.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cooperative.update({
      where: { id: cooperative.id },
      data: apres,
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'cooperative.update',
      resource: 'cooperatives',
      resourceId: cooperative.id,
      req,
      oldValue: avant,
      newValue: apres,
    });

    return updated;
  });
};

export const listMembers = async (cooperativeId, query, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);
  const { page, limit, sort, order, status, search } = query;

  const where = {
    cooperativeId,
    ...(status ? { status } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.cooperativeMember.findMany({
      where,
      ...paginationArgs({ page, limit }),
      orderBy: orderBy(sort, order, ['createdAt', 'joinedAt']),
    }),
    prisma.cooperativeMember.count({ where }),
  ]);

  // Enrichissement contrôlé : identité minimale du membre
  const userIds = items.map((m) => m.memberUserId);
  const profiles = await prisma.profile.findMany({
    where: { id: { in: userIds } },
    select: { id: true, firstName: true, lastName: true, phone: true, email: true },
  });
  const byId = new Map(profiles.map((p) => [p.id, p]));

  const enriched = items
    .map((m) => {
      const profile = byId.get(m.memberUserId);
      const label = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
      return {
        id: m.id,
        memberUserId: m.memberUserId,
        memberName: label || null,
        // Contacts masqués par défaut (P6) : visibles seulement si le membre
        // a autorisé la portée 'profile'
        contact: m.consentScopes.includes('profile')
          ? { phone: profile?.phone ?? null, email: profile?.email ?? null }
          : null,
        status: m.status,
        joinedAt: m.joinedAt,
        consentScopes: m.consentScopes,
      };
    })
    .filter((m) => !search || (m.memberName ?? '').toLowerCase().includes(search.toLowerCase()));

  return { items: enriched, total, page, limit };
};

/**
 * H-01 (audit pré-production) — anti-énumération : la réponse est IDENTIQUE
 * qu'un compte corresponde ou non à l'identifiant. Avant, « Aucun compte
 * AGRIKONNECT » (404) révélait l'inscription d'un e-mail ou d'un numéro.
 * Seul un membre déjà présent dans CETTE coopérative (déjà visible dans sa
 * liste) renvoie 409.
 */
export const MESSAGE_TRAITEMENT_UNIFORME = 'Invitation ou traitement enregistré si le compte existe.';

export const addMember = async (cooperativeId, payload, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const profile = await prisma.profile.findFirst({
    where: {
      OR: [{ email: payload.identifier.toLowerCase() }, { phone: payload.identifier }],
      deletedAt: null,
    },
    select: { id: true },
  });

  if (profile) {
    const existing = await prisma.cooperativeMember.findUnique({
      where: { cooperativeId_memberUserId: { cooperativeId, memberUserId: profile.id } },
    });
    if (existing) throw ApiError.conflict('Ce producteur est déjà membre ou invité');

    // COOP-02 : invitation avec consentement enregistré, trace d'audit atomique.
    await prisma.$transaction(async (tx) => {
      const member = await tx.cooperativeMember.create({
        data: {
          cooperativeId,
          memberUserId: profile.id,
          status: 'INVITED',
          consentScopes: payload.consentScopes,
          invitedBy: req.user.id,
          joinedAt: payload.joinedAt ?? null,
          consentRecordedAt: new Date(),
        },
      });

      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'cooperative.member.invite',
        resource: 'cooperative_members',
        resourceId: member.id,
        req,
        newValue: { cooperativeId, memberUserId: profile.id, consentScopes: payload.consentScopes },
      });
    });
  }

  return { processed: true, message: MESSAGE_TRAITEMENT_UNIFORME };
};

export const updateMember = async (cooperativeId, memberId, payload, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const member = await prisma.cooperativeMember.findUnique({ where: { id: memberId } });
  if (!member || member.cooperativeId !== cooperativeId) {
    throw ApiError.notFound('Membre introuvable');
  }

  // Audit M3 (2026-12-02) — modification et trace d'audit (retrait) atomiques.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cooperativeMember.update({
      where: { id: memberId },
      data: {
        ...(payload.status ? { status: payload.status } : {}),
        ...(payload.consentScopes ? { consentScopes: payload.consentScopes, consentRecordedAt: new Date() } : {}),
        ...(payload.status === 'ACTIVE' && !member.joinedAt ? { joinedAt: new Date() } : {}),
      },
    });

    if (payload.status === 'REMOVED') {
      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'cooperative.member.remove',
        resource: 'cooperative_members',
        resourceId: memberId,
        req,
      });
    } else if (payload.status || payload.consentScopes) {
      /*
       * D11 (arbitrage du 2026-12-02) — un changement de statut ou de
       * consentement ouvre ou ferme l'accès aux données du membre (COOP-05) :
       * il est tracé, avec l'état avant/après, dans la même transaction.
       */
      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'cooperative.member.update',
        resource: 'cooperative_members',
        resourceId: memberId,
        req,
        oldValue: { status: member.status, consentScopes: member.consentScopes },
        newValue: { status: updated.status, consentScopes: updated.consentScopes },
      });
    }

    return updated;
  });
};

/** H-01 — plafond de lignes d'un import (hors en-tête). */
export const MAX_LIGNES_IMPORT = 500;

/**
 * Coopérative vérifiée = demande `ORGANIZATION_VERIFIED` approuvée pour son
 * organisation (`verifications`, statut `APPROVED` : l'énumération du schéma
 * ne connaît pas de valeur `VERIFIED`).
 */
export const cooperativeVerifiee = async (organizationId, db = prisma) =>
  Boolean(await db.verification.findFirst({
    where: { organizationId, level: 'ORGANIZATION_VERIFIED', status: 'APPROVED' },
    select: { id: true },
  }));

/**
 * Analyse de FORMAT du fichier (pure, testée) : lignes sans identifiant et
 * doublons internes au fichier. Ne consulte jamais la base : son résultat ne
 * peut rien révéler de l'existence d'un compte.
 */
export const analyserImport = (lines) => {
  const headers = lines[0].split(/[,;]/).map((h) => h.trim().toLowerCase());
  if (!headers.includes('email') && !headers.includes('phone')) {
    throw ApiError.badRequest('Colonne « email » ou « phone » requise dans l\'en-tête');
  }
  const champ = headers.includes('email') ? 'email' : 'phone';
  const retenues = [];
  const problemes = [];
  const vus = new Set();
  for (let i = 1; i < lines.length; i += 1) {
    const values = lines[i].split(/[,;]/).map((v) => v.trim());
    const row = Object.fromEntries(headers.map((h, idx) => [h, values[idx] ?? '']));
    const line = i + 1;
    const identifier = (row.email || row.phone || '').toLowerCase();
    if (!identifier) {
      problemes.push({ line, status: 'error', reason: 'Email ou téléphone manquant' });
      continue;
    }
    if (vus.has(identifier)) {
      problemes.push({ line, status: 'duplicate', reason: 'Doublon dans le fichier' });
      continue;
    }
    vus.add(identifier);
    const scopes = (row.consentscopes || 'profile')
      .split('|')
      .map((x) => x.trim())
      .filter((x) => ['profile', 'plots', 'productions', 'soil'].includes(x));
    retenues.push({ identifier, consentScopes: scopes.length ? scopes : ['profile'] });
  }
  return { champ, retenues, problemes };
};

/**
 * COOP-03 — import CSV de membres.
 *
 * H-01 (audit pré-production) :
 * - réservé aux coopératives VÉRIFIÉES (403 sinon) ;
 * - au plus `MAX_LIGNES_IMPORT` lignes ;
 * - réponse UNIFORME : seules les erreurs de FORMAT (identifiant manquant,
 *   doublon dans le fichier) sont détaillées. Ni l'essai à blanc ni l'import
 *   réel ne disent quel identifiant correspond à un compte ; le décompte réel
 *   (invités, déjà membres, sans compte) n'est écrit que dans le journal
 *   d'audit, consultable par l'administration ;
 * - M-13 : lectures groupées (`findMany … in`) puis `createMany`, dans UNE
 *   transaction courte, au lieu de deux requêtes par ligne.
 *
 * `summary.created` est conservé pour les clients déjà déployés : il compte
 * les lignes ACCEPTÉES (égal à `summary.accepted`), pas les comptes trouvés.
 */
export const importMembers = async (cooperativeId, { csv, dryRun }, req) => {
  const cooperative = await assertCooperative(cooperativeId, req.tenant.organizationId);
  if (!(await cooperativeVerifiee(cooperative.organizationId))) {
    throw ApiError.forbidden(
      'L\'import de membres est réservé aux coopératives vérifiées par AGRIKONNECT.',
      { cooperativeNotVerified: true },
    );
  }

  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length);
  if (lines.length < 2) throw ApiError.badRequest('Le fichier doit contenir un en-tête et au moins une ligne');
  if (lines.length - 1 > MAX_LIGNES_IMPORT) {
    throw ApiError.badRequest(`Import limité à ${MAX_LIGNES_IMPORT} lignes par fichier`, [
      { field: 'csv', code: 'TOO_MANY_LINES', message: `Import limité à ${MAX_LIGNES_IMPORT} lignes par fichier` },
    ]);
  }

  const { champ, retenues, problemes } = analyserImport(lines);
  const summary = {
    totalLines: lines.length - 1,
    accepted: retenues.length,
    created: retenues.length,
    duplicates: problemes.filter((p) => p.status === 'duplicate').length,
    errors: problemes.filter((p) => p.status === 'error').length,
    dryRun,
  };
  const reponse = { summary, results: problemes, message: MESSAGE_TRAITEMENT_UNIFORME };
  if (dryRun || retenues.length === 0) return reponse;

  await prisma.$transaction(async (tx) => {
    const identifiants = retenues.map((r) => r.identifier);
    const profils = await tx.profile.findMany({
      where: { [champ]: { in: identifiants }, deletedAt: null },
      select: { id: true, email: true, phone: true },
    });
    const parIdentifiant = new Map(profils.map((p) => [String(p[champ] ?? '').toLowerCase(), p.id]));
    const trouves = retenues
      .map((r) => ({ ...r, memberUserId: parIdentifiant.get(r.identifier) }))
      .filter((r) => r.memberUserId);

    const deja = trouves.length
      ? await tx.cooperativeMember.findMany({
        where: { cooperativeId, memberUserId: { in: trouves.map((r) => r.memberUserId) } },
        select: { memberUserId: true },
      })
      : [];
    const dejaMembres = new Set(deja.map((m) => m.memberUserId));
    const aInviter = trouves.filter((r) => !dejaMembres.has(r.memberUserId));

    if (aInviter.length) {
      const maintenant = new Date();
      await tx.cooperativeMember.createMany({
        data: aInviter.map((r) => ({
          cooperativeId,
          memberUserId: r.memberUserId,
          status: 'INVITED',
          consentScopes: r.consentScopes,
          invitedBy: req.user.id,
          consentRecordedAt: maintenant,
        })),
        skipDuplicates: true,
      });
    }

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'cooperative.members.import',
      resource: 'cooperative_members',
      resourceId: cooperativeId,
      req,
      newValue: {
        ...summary,
        invited: aInviter.length,
        alreadyMembers: trouves.length - aInviter.length,
        withoutAccount: retenues.length - trouves.length,
      },
    });
  }, { maxWait: 10_000, timeout: 30_000 });

  return reponse;
};

/**
 * COOP-04 — vue consolidée : nombre de membres, superficie, cultures,
 * production agrégée des membres AYANT AUTORISÉ les portées correspondantes.
 */
/**
 * Adhésions ACTIVES des membres à leur organisation INDIVIDUELLE (non supprimée).
 * Deux requêtes simples plutôt qu'un filtre relationnel : même résultat, et
 * vérifiable aussi bien sur PostgreSQL que sur le Prisma simulé des tests.
 */
export const adhesionsIndividuelles = async (userIds) => {
  if (!userIds.length) return [];
  const memberships = await prisma.membership.findMany({
    where: { userId: { in: userIds }, status: 'ACTIVE' },
    select: { userId: true, organizationId: true },
  });
  if (!memberships.length) return [];
  const individuelles = await prisma.organization.findMany({
    where: { id: { in: [...new Set(memberships.map((m) => m.organizationId))] }, type: 'INDIVIDUAL', deletedAt: null },
    select: { id: true },
  });
  const ids = new Set(individuelles.map((o) => o.id));
  return memberships.filter((m) => ids.has(m.organizationId));
};

export const overview = async (cooperativeId, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const members = await prisma.cooperativeMember.findMany({
    where: { cooperativeId, status: 'ACTIVE' },
    select: { memberUserId: true, consentScopes: true },
  });

  const userIds = members.map((m) => m.memberUserId);

  /*
   * Le consentement d'un membre porte sur SES données de producteur, rangées
   * dans son organisation individuelle (CDC D2). Sans ce filtre, la carte
   * `userId → organisation` retenait une adhésion arbitraire : une entreprise
   * où le membre est salarié, voire la coopérative elle-même, dont les
   * parcelles se retrouvaient agrégées sans aucun consentement.
   */
  const memberships = await adhesionsIndividuelles(userIds);

  const orgByUser = new Map(memberships.map((m) => [m.userId, m.organizationId]));

  const plotsAuthorized = members
    .filter((m) => m.consentScopes.includes('plots'))
    .map((m) => orgByUser.get(m.memberUserId))
    .filter(Boolean);

  const productionsAuthorized = members
    .filter((m) => m.consentScopes.includes('productions'))
    .map((m) => orgByUser.get(m.memberUserId))
    .filter(Boolean);

  const farmOrganizationIds = [...new Set(plotsAuthorized)];
  const [farms, plots, productions, crops] = await Promise.all([
    farmOrganizationIds.length
      ? prisma.farm.count({
          where: { organizationId: { in: farmOrganizationIds }, deletedAt: null },
        })
      : 0,
    plotsAuthorized.length
      ? prisma.plot.findMany({
          where: { organizationId: { in: plotsAuthorized }, deletedAt: null },
          select: { areaHa: true, currentCropId: true },
        })
      : [],
    productionsAuthorized.length
      ? prisma.production.groupBy({
          by: ['cropId'],
          where: { organizationId: { in: productionsAuthorized }, deletedAt: null },
          _sum: { quantityKg: true },
          _count: { _all: true },
        })
      : [],
    prisma.crop.findMany({ select: { id: true, names: true, slug: true } }),
  ]);

  const cropById = new Map(crops.map((c) => [c.id, c]));

  const totalAreaHa = Math.round(plots.reduce((acc, p) => acc + (p.areaHa ?? 0), 0) * 100) / 100;

  return {
    members: {
      total: members.length,
      withPlotsConsent: plotsAuthorized.length,
      withProductionsConsent: productionsAuthorized.length,
    },
    farms: {
      count: farms,
      scope: 'membres ayant autorisé la portée « plots »',
    },
    plots: {
      count: plots.length,
      totalAreaHa,
      // Note explicite : n'inclut que les membres ayant autorisé la portée
      scope: 'membres ayant autorisé la portée « plots »',
    },
    productions: {
      byCrop: productions.map((p) => ({
        cropId: p.cropId,
        crop: cropById.get(p.cropId)?.names?.fr ?? p.cropId,
        records: p._count._all,
        quantityKg: p._sum.quantityKg ?? 0,
      })),
      scope: 'membres ayant autorisé la portée « productions »',
      source: 'declared',
    },
    crops: [...new Set(plots.map((p) => p.currentCropId).filter(Boolean))].map((id) => ({
      id,
      name: cropById.get(id)?.names?.fr ?? id,
    })),
  };
};
