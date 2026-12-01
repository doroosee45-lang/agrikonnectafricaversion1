import { z } from 'zod';
import { paginationSchema } from '../../shared/pagination.js';

const productionFieldsSchema = z.object({
  id: z.string().min(20).max(40).optional(),
  farmId: z.string().min(10).max(60),
  plotId: z.string().min(10).max(60).optional(),
  cropId: z.string().min(1).max(60),
  harvestDate: z.coerce.date().optional(),
  harvestedAt: z.coerce.date().optional(),
  season: z.string().trim().min(1).max(40).optional(),
  quantity: z.coerce.number().positive('Quantité positive requise'),
  unit: z.enum(['KG', 'TONNE', 'SAC_50KG', 'SAC_100KG']),
  qualityGrade: z.enum(['GRADE_A', 'GRADE_B', 'STANDARD']).optional(),
  quality: z.string().trim().max(60).optional(),
  lossesQuantity: z.coerce.number().min(0).optional(),
  observations: z.string().trim().max(2000).optional(),
  destination: z.string().trim().max(120).optional(),
});

export const createProductionSchema = productionFieldsSchema
  .superRefine((production, ctx) => {
    if (!production.harvestDate && !production.harvestedAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'La date de récolte est requise',
        path: ['harvestDate'],
      });
    }
  });

export const updateProductionSchema = productionFieldsSchema.omit({ id: true }).partial().strict();

export const listProductionsSchema = paginationSchema.extend({
  farmId: z.string().min(10).max(60).optional(),
  plotId: z.string().min(10).max(60).optional(),
  cropId: z.string().trim().max(60).optional(),
  season: z.string().trim().max(40).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const statsSchema = z.object({
  groupBy: z.enum(['crop', 'plot', 'month', 'year']).default('crop'),
  farmId: z.string().min(10).max(60).optional(),
  season: z.string().trim().max(40).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const productionIdParam = z.object({ id: z.string().min(10).max(60) });
