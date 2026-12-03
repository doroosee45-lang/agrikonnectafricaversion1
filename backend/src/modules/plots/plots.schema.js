import { z } from 'zod';
import { paginationSchema } from '../../shared/pagination.js';

/**
 * Bornes des polygones (audit pré-production M-05 / H-03) : un anneau compte au
 * plus 2 000 sommets et un polygone au plus 10 anneaux (contour + 9 trous).
 * Sans ces plafonds, 25 000 sommets passaient (544 Ko, 545 ms) et gonflaient
 * chaque liste de parcelles.
 */
export const MAX_SOMMETS_ANNEAU = 2000;
export const MAX_ANNEAUX_POLYGONE = 10;

/** Aire planaire (formule du lacet) en degrés² : 0 = anneau dégénéré (points alignés ou confondus). */
export const aireAnneau = (coordinates) => {
  let somme = 0;
  for (let i = 0; i < coordinates.length - 1; i += 1) {
    const [x1, y1] = coordinates[i];
    const [x2, y2] = coordinates[i + 1];
    somme += x1 * y2 - x2 * y1;
  }
  return Math.abs(somme) / 2;
};

const ring = z
  .array(z.tuple([z.coerce.number().min(-180).max(180), z.coerce.number().min(-90).max(90)]))
  .min(4)
  .max(MAX_SOMMETS_ANNEAU, `Un anneau compte au plus ${MAX_SOMMETS_ANNEAU} sommets`)
  .refine((coordinates) => {
    const first = coordinates[0];
    const last = coordinates.at(-1);
    return first?.[0] === last?.[0] && first?.[1] === last?.[1];
  }, 'Le polygone GeoJSON doit être fermé')
  .refine(
    (coordinates) => new Set(coordinates.slice(0, -1).map(([x, y]) => `${x},${y}`)).size >= 3 && aireAnneau(coordinates) > 0,
    'Anneau dégénéré : au moins 3 sommets distincts non alignés sont requis',
  );

export const geometrySchema = z.union([
  z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.coerce.number().min(-180).max(180), z.coerce.number().min(-90).max(90)]),
  }),
  z.object({
    type: z.literal('Polygon'),
    coordinates: z.array(ring).min(1).max(MAX_ANNEAUX_POLYGONE, `Un polygone compte au plus ${MAX_ANNEAUX_POLYGONE} anneaux`),
  }),
]);

/** PLOT-01 / PLOT-02 */
export const createPlotSchema = z.object({
  id: z.string().min(20).max(40).optional(),
  farmId: z.string().min(10).max(60),
  name: z.string().trim().min(2, 'Nom requis').max(120),
  areaHa: z.coerce.number().min(0).max(1_000_000).optional(),
  geometry: geometrySchema,
  soilType: z.enum(['ARGILEUX', 'SABLEUX', 'LIMONEUX', 'SABLO_ARGILEUX', 'EQUILIBRE']).optional(),
  description: z.string().trim().max(2000).optional(),
  currentCropId: z.string().min(1).max(60).optional(),
  plantingDate: z.coerce.date().optional(),
  status: z.enum(['ACTIVE', 'FALLOW', 'PREPARATION', 'ARCHIVED', 'PLANTED', 'GROWING', 'HARVESTED', 'RESTING']).default('FALLOW'),
});

export const updatePlotSchema = createPlotSchema
  .omit({ id: true, farmId: true })
  .partial()
  .strict()
  .extend({
    farmId: z.string().min(10).max(60).optional(),
    // PLOT-03 — jeton de concurrence optimiste : la version lue par le client.
    version: z.coerce.number().int().min(0).optional(),
  });

export const listPlotsSchema = paginationSchema.extend({
  farmId: z.string().min(10).max(60).optional(),
  status: z.enum(['ACTIVE', 'FALLOW', 'PREPARATION', 'ARCHIVED', 'PLANTED', 'GROWING', 'HARVESTED', 'RESTING']).optional(),
  cropId: z.string().trim().max(60).optional(),
  search: z.string().trim().max(80).optional(),
});

/** PLOT-03 — historique cultural */
export const cropHistorySchema = z.object({
  id: z.string().min(20).max(40).optional(),
  season: z.string().trim().min(1, 'Saison requise').max(40),
  year: z.coerce.number().int().min(1950).max(new Date().getFullYear() + 1),
  cropId: z.string().min(1).max(60),
  plantedAt: z.coerce.date().optional(),
  harvestedAt: z.coerce.date().optional(),
  declaredYield: z.coerce.number().min(0).optional(),
  unit: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const plotIdParam = z.object({ id: z.string().min(10).max(60) });
export const historyIdParam = z.object({ id: z.string().min(10).max(60), historyId: z.string().min(10).max(60) });
