/**
 * API d'intégration inter-blocs (lecture seule) — `/api/v1/integration`.
 *
 * Consommateurs : Bloc 2 (GeoAI V3, IoT V4, IA V8) et Bloc 3 (V9, V10).
 * Authentification par jeton de service (`middleware/serviceAuth.js`), jamais
 * par session utilisateur. Aucun accès direct aux tables du Bloc 1.
 */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler.js';
import { success } from '../../shared/http/response.js';
import { validate } from '../../middleware/validate.js';
import { serviceAuth } from '../../middleware/serviceAuth.js';
import * as service from './integration.service.js';
import * as schema from './integration.schema.js';

const router = Router();

router.use(serviceAuth);

router.get(
  '/events',
  validate(schema.listEventsSchema, 'query'),
  asyncHandler(async (req, res) => success(res, await service.listEvents(req.query))),
);
router.get(
  '/farms/:id',
  validate(schema.resourceIdParam, 'params'),
  asyncHandler(async (req, res) => success(res, await service.getFarm(req.params.id, req))),
);
router.get(
  '/plots/:id',
  validate(schema.resourceIdParam, 'params'),
  asyncHandler(async (req, res) => success(res, await service.getPlot(req.params.id, req))),
);
router.get(
  '/harvests/:id',
  validate(schema.resourceIdParam, 'params'),
  asyncHandler(async (req, res) => success(res, await service.getHarvest(req.params.id, req))),
);

export default router;
