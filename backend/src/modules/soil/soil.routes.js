import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler.js';
import { authenticate } from '../../middleware/auth.js';
import { resolveTenant } from '../../middleware/tenant.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './soil.controller.js';
import * as schema from './soil.schema.js';

/**
 * Module Soil & Crop Intelligence — piste S1.
 * Monté sous /plots : les routes sont donc /plots/:id/soil-assessments, etc.
 */
const router = Router();

router.use(authenticate, resolveTenant);

router.get(
  '/:id/soil-assessments',
  authorize('soil.read'),
  validate(schema.plotParam, 'params'),
  asyncHandler(controller.list),
);

router.get(
  '/:id/soil-profile',
  authorize('soil.read'),
  validate(schema.plotParam, 'params'),
  asyncHandler(controller.latestProfile),
);

router.post(
  '/:id/soil-assessments',
  authorize('soil.write'),
  validate(schema.plotParam, 'params'),
  validate(schema.createAssessmentSchema),
  asyncHandler(controller.create),
);

router.patch(
  '/:id/soil-assessments/:assessmentId',
  authorize('soil.write'),
  validate(schema.assessmentParam, 'params'),
  validate(schema.updateAssessmentSchema),
  asyncHandler(controller.update),
);

router.delete(
  '/:id/soil-assessments/:assessmentId',
  authorize('soil.write'),
  validate(schema.assessmentParam, 'params'),
  asyncHandler(controller.archive),
);

/*
 * Périmètre V1 : seul le module Sol S1 (SOIL-01 à SOIL-03 — analyses et profil)
 * est monté. L'intelligence agronomique S2/S3 (compatibilité, rotation, plan
 * agricole, estimation de rendement — V2 §6 / V3 §6) reviendra avec le Bloc 2.
 */

export default router;
