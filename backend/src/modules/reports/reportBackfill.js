/**
 * P02-BF-01 — reprise LOCALE des anciens signalements de messages (DC-B7).
 *
 * Source : entrées `audit_logs` d'action `message.report` (ressource
 * `messages`), seule trace écrite par l'ancien `POST /messaging/messages/:id/report`.
 *
 * Décisions appliquées :
 *  - R-10 : les signalements repris sont créés au statut OPEN ;
 *  - Q-7 (option A) : même normalisation des motifs que l'API (D-5, Q-6) ;
 *  - Q-15 (option A) / QC-11 : les cas incomplets sont des ANOMALIES tracées
 *    dans un rapport technique séparé, jamais des signalements exploitables :
 *      · déclarant introuvable ou supprimé : son identité n'est pas inventée ;
 *      · message introuvable : aucune preuve n'est fabriquée ;
 *      · motif impossible à normaliser : jamais converti en OTHER ;
 *  - DC-B3 : preuve = instantané du message s'il existe encore, capturé à la
 *    date de la reprise (`capturedAt`) ;
 *  - DN-5 : aucun doublon — une seconde exécution ne crée rien ;
 *  - D-7 : les signalements repris suivent ensuite le cycle normal.
 *
 * Mode SIMULATION par défaut : rien n'est écrit, le rapport décrit ce qui
 * serait fait. L'écriture exige `appliquer: true`.
 */
import { resolveId } from '../../shared/ids.js';
import { audit } from '../../shared/audit.js';
import { DOMAIN_EVENTS, publishDomainEvent } from '../../shared/domainEvents.js';
import { normaliserMotifMessage } from './reportReasons.js';
import { AGREGAT_SIGNALEMENT, SUJET_MESSAGE, instantaneMessage } from './reports.service.js';

export const ACTION_SOURCE = 'message.report';
export const STATUTS_OUVERTS = ['OPEN', 'REVIEWING', 'ESCALATED'];

/** Types d'anomalie du rapport technique (QC-11). */
export const ANOMALIES = Object.freeze({
  DECLARANT_ABSENT: 'REPORTER_MISSING',
  DECLARANT_SUPPRIME: 'REPORTER_DELETED',
  MESSAGE_ABSENT: 'MESSAGE_MISSING',
  MOTIF_NON_NORMALISABLE: 'REASON_NOT_NORMALIZABLE',
  PROPRE_MESSAGE: 'OWN_MESSAGE',
});

const motifSource = (entree) => {
  const valeur = entree.newValue && typeof entree.newValue === 'object' ? entree.newValue.reason : null;
  return typeof valeur === 'string' ? valeur : null;
};

/**
 * Exécute la reprise. `db` : client Prisma (base LOCALE uniquement, voir le
 * script). Renvoie `{ mode, examinees, creees, dejaPresentes, anomalies, details }`.
 */
export const reprendreSignalements = async ({ db, appliquer = false, maintenant = new Date() }) => {
  const entrees = await db.auditLog.findMany({
    where: { action: ACTION_SOURCE, resource: 'messages' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  const rapport = {
    mode: appliquer ? 'APPLICATION' : 'SIMULATION',
    executeLe: maintenant.toISOString(),
    examinees: entrees.length,
    creees: 0,
    dejaPresentes: 0,
    anomalies: [],
    details: [],
  };
  const vus = new Set();

  for (const entree of entrees) {
    const base = { auditLogId: entree.id, messageId: entree.resourceId, reporterId: entree.actorId };
    const anomalie = (type) => rapport.anomalies.push({ ...base, type });

    if (!entree.actorId) { anomalie(ANOMALIES.DECLARANT_ABSENT); continue; }
    // eslint-disable-next-line no-await-in-loop
    const declarant = await db.profile.findUnique({ where: { id: entree.actorId }, select: { id: true, status: true, deletedAt: true } })
      .catch(() => null);
    if (!declarant) { anomalie(ANOMALIES.DECLARANT_ABSENT); continue; }
    if (declarant.deletedAt || declarant.status === 'DELETED') { anomalie(ANOMALIES.DECLARANT_SUPPRIME); continue; }

    // eslint-disable-next-line no-await-in-loop
    const message = entree.resourceId ? await db.message.findUnique({ where: { id: entree.resourceId } }) : null;
    if (!message) { anomalie(ANOMALIES.MESSAGE_ABSENT); continue; }
    if (message.senderId === entree.actorId) { anomalie(ANOMALIES.PROPRE_MESSAGE); continue; }

    const brut = motifSource(entree);
    const motif = normaliserMotifMessage(brut);
    if (!motif.ok) { rapport.anomalies.push({ ...base, type: ANOMALIES.MOTIF_NON_NORMALISABLE, motif: brut }); continue; }

    const cle = `${entree.actorId}|${message.id}`;
    // eslint-disable-next-line no-await-in-loop
    const existant = vus.has(cle) || await db.report.findFirst({
      where: { reporterId: entree.actorId, subjectType: SUJET_MESSAGE, subjectId: message.id, status: { in: STATUTS_OUVERTS } },
      select: { id: true },
    });
    if (existant) { rapport.dejaPresentes += 1; continue; }
    vus.add(cle);

    const { evidence, externesExclues } = instantaneMessage(message, maintenant);
    const donnees = {
      id: resolveId(),
      reporterId: entree.actorId,
      subjectType: SUJET_MESSAGE,
      subjectId: message.id,
      reason: motif.reason,
      details: motif.legacy || motif.reason !== String(brut).trim() ? String(brut).trim() : null,
      status: 'OPEN',
      evidence,
      createdAt: entree.createdAt,
    };
    rapport.details.push({ ...base, reason: motif.reason, legacy: motif.legacy });

    if (appliquer) {
      // eslint-disable-next-line no-await-in-loop
      await db.$transaction(async (tx) => {
        const cree = await tx.report.create({ data: donnees });
        await audit({
          db: tx,
          actorId: null,
          action: 'report.create',
          resource: 'reports',
          resourceId: cree.id,
          newValue: {
            subjectType: SUJET_MESSAGE,
            subjectId: message.id,
            reason: motif.reason,
            backfillOf: entree.id,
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
      });
    }
    rapport.creees += 1;
  }

  return rapport;
};
