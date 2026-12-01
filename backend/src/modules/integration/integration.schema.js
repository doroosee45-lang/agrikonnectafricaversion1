import { z } from 'zod';

const csv = z
  .string()
  .trim()
  .max(400)
  .transform((value) => value.split(',').map((part) => part.trim()).filter(Boolean));

export const listEventsSchema = z.object({
  /** Curseur exclusif : dernière `sequence` déjà traitée par le consommateur. */
  after: z.string().trim().regex(/^\d{1,19}$/, 'Curseur numérique attendu').default('0'),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  types: csv.optional(),
  countryCode: z.string().trim().length(2).toUpperCase().optional(),
  organizationId: z.string().trim().min(10).max(60).optional(),
});

export const resourceIdParam = z.object({ id: z.string().trim().min(10).max(60) });
