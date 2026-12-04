import { z } from 'zod';
import { paginationSchema } from '../../shared/pagination.js';
import { MOTIFS_COMMUNS } from './reportReasons.js';
import { DECISION_MIN, JUSTIFICATION_MIN } from './reportLifecycle.js';

export const createReportSchema = z.object({
  subjectType: z.enum(['FARM', 'PLOT', 'PRODUCTION', 'USER', 'COOPERATIVE']),
  subjectId: z.string().min(1).max(60),
  // D-6 / DC-B1 — HARASSMENT accepté par le contrat partagé ; FAKE_PROFILE
  // limité aux profils (QC-7, contrôlé dans le service).
  reason: z.enum(MOTIFS_COMMUNS),
  details: z.string().trim().max(1500).optional(),
});

export const reviewReportSchema = z
  .object({
    // P02-MOD-04 — ESCALATED : transmission à un administrateur (MESSAGE seulement).
    status: z.enum(['REVIEWING', 'RESOLVED', 'REJECTED', 'ESCALATED']),
    decision: z.string().trim().max(500).optional(),
    // DN-11 / QC-6 — champ dédié, conservé dans AuditLog (aucune colonne).
    justification: z.string().trim().max(1000).optional(),
  })
  .refine((d) => ['REVIEWING', 'ESCALATED'].includes(d.status) || (d.decision && d.decision.length >= DECISION_MIN), {
    message: 'Une décision est requise pour clôturer un signalement',
    path: ['decision'],
  })
  .refine((d) => d.status !== 'ESCALATED' || (d.justification && d.justification.length >= JUSTIFICATION_MIN), {
    message: 'Une justification d’au moins 10 caractères est requise',
    path: ['justification'],
  });

export const listReportsSchema = paginationSchema.extend({
  status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'REJECTED', 'ESCALATED']).optional(),
  // DN-4.10 — file des signalements de messages : filtre par sujet.
  subjectType: z.enum(['FARM', 'PLOT', 'PRODUCTION', 'USER', 'COOPERATIVE', 'MESSAGE']).optional(),
});

/** DN-4.8 — « Mes signalements » : pagination seule. */
export const myReportsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

/** P02-MOD-02 — corps de `POST /messaging/messages/:id/report` (D-5 : ancien format admis). */
export const messageReportSchema = z.object({
  reason: z.string().trim().min(1, 'Motif requis').max(500),
  details: z.string().trim().max(1500).optional(),
  // QC-16 — version de l'application, facultative, lorsqu'elle existe.
  appVersion: z.string().trim().min(1).max(40).optional(),
});

export const reportIdParam = z.object({ id: z.string().min(10).max(60) });
