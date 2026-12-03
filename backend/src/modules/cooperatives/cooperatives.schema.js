import { z } from 'zod';
import { paginationSchema } from '../../shared/pagination.js';

/** COOP-02 — invitation / adhésion d'un membre */
export const addMemberSchema = z.object({
  identifier: z.string().trim().min(3, 'Email ou téléphone du membre requis').max(120),
  consentScopes: z
    .array(z.enum(['profile', 'plots', 'productions', 'soil']))
    .max(4)
    .default(['profile']),
  joinedAt: z.coerce.date().optional(),
});

export const updateMemberSchema = z
  .object({
    status: z.enum(['INVITED', 'ACTIVE', 'REMOVED']).optional(),
    consentScopes: z.array(z.enum(['profile', 'plots', 'productions', 'soil'])).max(4).optional(),
  })
  .strict();

export const memberParam = z.object({
  id: z.string().min(10).max(60),
  memberId: z.string().min(1).max(60),
});

export const listMembersSchema = paginationSchema.extend({
  status: z.enum(['INVITED', 'ACTIVE', 'REMOVED']).optional(),
  search: z.string().trim().max(80).optional(),
});

/**
 * COOP-01 — mise à jour de la coopérative de l'organisation active (audit
 * pré-production M-03 : la route n'avait AUCUN schéma ; 900 Ko de description
 * passaient et `foundedYear` n'était rejeté que par Prisma).
 */
export const updateCooperativeSchema = z
  .object({
    legalStatus: z.string().trim().min(2).max(120).nullable().optional(),
    foundedYear: z.coerce.number().int().min(1800).max(new Date().getFullYear()).nullable().optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    province: z.string().trim().min(2).max(120).nullable().optional(),
    territory: z.string().trim().min(2).max(120).nullable().optional(),
  })
  .strict()
  .refine((valeurs) => Object.keys(valeurs).length > 0, 'Au moins un champ à modifier');

/**
 * COOP-03 — import CSV en texte brut. H-01 : au plus 500 lignes (contrôlé par
 * le service) ; 500 lignes d'identifiants tiennent largement dans 100 000 caractères.
 */
export const importMembersSchema = z.object({
  csv: z.string().min(5, 'Contenu CSV requis').max(100_000),
  /** Colonnes attendues : email | phone | firstName | lastName | consentScopes */
  dryRun: z.coerce.boolean().default(false),
});

export const cooperativeIdParam = z.object({ id: z.string().min(10).max(60) });

/** COOP-10 — offre groupée */
export const groupOfferSchema = z.object({
  id: z.string().min(20).max(40).optional(),
  cropId: z.string().min(10).max(60),
  season: z.string().trim().max(40).optional(),
  title: z.string().trim().min(3).max(160),
  quality: z.string().trim().max(120).optional(),
  pricePerUnit: z.number().positive().optional(),
  currency: z.string().trim().length(3).toUpperCase().default('USD'),
  countryCode: z.string().trim().length(2).toUpperCase().optional(),
});

export const groupOfferPreviewSchema = z.object({
  cropId: z.string().min(10).max(60),
  season: z.string().trim().max(40).optional(),
});

export const groupOfferParam = z.object({
  id: z.string().min(10).max(60),
  offerId: z.string().min(10).max(60),
});

export const groupOfferQuery = z.object({
  status: z.enum(['PROPOSED', 'CONFIRMED', 'CANCELLED']).optional(),
});

export const groupOfferCancelSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});
