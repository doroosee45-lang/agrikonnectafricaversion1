import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler.js';
import { authenticate } from '../../middleware/auth.js';
import { resolveTenant } from '../../middleware/tenant.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './reports.controller.js';
import * as schema from './reports.schema.js';

/** Signalement par un utilisateur — monté sous /reports. */
const router = Router();

router.post(
  '/',
  authenticate,
  resolveTenant,
  authorize('reports.create'),
  validate(schema.createReportSchema),
  asyncHandler(controller.create),
);

/*
 * DN-4.8 / DN-10 — « Mes signalements » : authentification seule (aucune
 * organisation requise) ; chacun ne lit que ses propres signalements.
 */
router.get(
  '/me',
  authenticate,
  validate(schema.myReportsSchema, 'query'),
  asyncHandler(controller.listMine),
);

export default router;

/** Modération — montée sous /admin/reports. */
export const adminRouter = Router();

adminRouter.use(authenticate, resolveTenant);

adminRouter.get(
  '/',
  authorize('reports.review'),
  validate(schema.listReportsSchema, 'query'),
  asyncHandler(controller.listForModeration),
);

// DN-4.7 — détail avec preuve (audit `evidence.view`) ; contexte à la demande (audit `report.context.view`).
adminRouter.get(
  '/:id',
  authorize('reports.review'),
  validate(schema.reportIdParam, 'params'),
  asyncHandler(controller.getForModeration),
);

adminRouter.get(
  '/:id/context',
  authorize('reports.review'),
  validate(schema.reportIdParam, 'params'),
  asyncHandler(controller.getContext),
);

adminRouter.patch(
  '/:id',
  authorize('reports.review'),
  validate(schema.reportIdParam, 'params'),
  validate(schema.reviewReportSchema),
  asyncHandler(controller.review),
);
