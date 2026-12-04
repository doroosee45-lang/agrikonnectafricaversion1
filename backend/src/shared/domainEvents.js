/**
 * Événements de domaine du Bloc 1 (outbox `domain_events`).
 *
 * Contrat inter-blocs : le Bloc 2 (GeoAI V3, IoT V4, IA V8) et le Bloc 3
 * (conformité V9, API partenaires V10) ne lisent jamais les tables internes du
 * Bloc 1. Ils consomment ce journal via `GET /api/v1/integration/events`
 * (curseur `sequence`), puis récupèrent l'état courant d'une ressource par son
 * identifiant stable.
 *
 * Règles :
 *   - `type` est un nom stable et versionné par `schemaVersion` ; on n'en
 *     change jamais le sens, on en ajoute un nouveau ;
 *   - `payload` ne porte que des identifiants et des champs métier, jamais de
 *     données personnelles (nom, téléphone, e-mail) ;
 *   - passer le client transactionnel `db` quand l'opération l'est, pour que
 *     l'événement n'existe que si l'écriture métier a été validée ;
 *   - comme l'audit : dans une transaction (`db` transactionnel), un échec
 *     remonte et annule l'opération ; hors transaction, il est seulement
 *     tracé au niveau `error`.
 */
import { prisma } from '../config/prisma.js';
import { logger } from './http/logger.js';

/** Catalogue des événements publiés par le socle V1. */
export const DOMAIN_EVENTS = Object.freeze({
  FARM_CREATED: 'farm.created',
  FARM_UPDATED: 'farm.updated',
  FARM_ARCHIVED: 'farm.archived',
  FARM_VISIBILITY_CHANGED: 'farm.visibility_changed',
  PLOT_CREATED: 'plot.created',
  PLOT_UPDATED: 'plot.updated',
  /** Bornage modifié : déclenche le recalcul GeoAI (sols, végétation, climat). */
  PLOT_BOUNDARY_CHANGED: 'plot.boundary_changed',
  PLOT_ARCHIVED: 'plot.archived',
  HARVEST_DECLARED: 'harvest.declared',
  HARVEST_UPDATED: 'harvest.updated',
  HARVEST_ARCHIVED: 'harvest.archived',
  MEMBERSHIP_ROLES_CHANGED: 'membership.roles_changed',
  /**
   * P-02 (Q-9, QC-8, DN-4.6) — cycle de vie des signalements. Aucune donnée
   * personnelle ; `aggregateType = report`. Ces types sont INTERNES : exclus de
   * `GET /integration/events` (voir `EVENEMENTS_HORS_INTEGRATION`).
   */
  REPORT_CREATED: 'report.created',
  REPORT_STATUS_CHANGED: 'report.status_changed',
});

/** P-02 / QC-8 — types jamais servis par l'API d'intégration (P02-MOD-07). */
export const EVENEMENTS_HORS_INTEGRATION = Object.freeze([
  DOMAIN_EVENTS.REPORT_CREATED,
  DOMAIN_EVENTS.REPORT_STATUS_CHANGED,
]);

export const publishDomainEvent = async ({
  type,
  aggregateType,
  aggregateId,
  organizationId = null,
  countryCode = null,
  actorId = null,
  payload = {},
  schemaVersion = 1,
  db = prisma,
}) => {
  // TX1-RC4 : dans une transaction, l'échec remonte et annule l'opération.
  const strict = db !== prisma;
  try {
    await db.domainEvent.create({
      data: {
        type,
        aggregateType,
        aggregateId: String(aggregateId),
        organizationId,
        countryCode,
        actorId,
        schemaVersion,
        payload,
      },
    });
  } catch (error) {
    logger.error(`Échec de la publication de l'événement ${type} (${aggregateType}:${aggregateId}) :`, error);
    if (strict) throw error;
  }
};

/** Sérialise un événement pour l'API d'intégration (BigInt → chaîne). */
export const eventDto = (event) => ({
  id: event.id,
  sequence: event.sequence.toString(),
  type: event.type,
  schemaVersion: event.schemaVersion,
  aggregateType: event.aggregateType,
  aggregateId: event.aggregateId,
  organizationId: event.organizationId,
  countryCode: event.countryCode,
  actorId: event.actorId,
  payload: event.payload,
  occurredAt: event.occurredAt,
});
