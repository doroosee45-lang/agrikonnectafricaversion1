import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler.js';
import { authenticate } from '../../middleware/auth.js';
import { resolveTenant } from '../../middleware/tenant.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { importMembersLimiter } from '../../middleware/rateLimit.js';
import * as controller from './cooperatives.controller.js';
import * as schema from './cooperatives.schema.js';

const router = Router();

router.use(authenticate, resolveTenant);

// COOP-01 — coopérative de l'organisation active
router.get('/current', authorize('cooperatives.read'), asyncHandler(controller.getCurrent));
// M-03 — corps strict et borné (description ≤ 3 000 caractères, année plausible)
router.patch(
  '/current',
  authorize('cooperatives.write'),
  validate(schema.updateCooperativeSchema),
  asyncHandler(controller.updateCurrent),
);
router.get('/memberships/me', authorize('cooperatives.read'), asyncHandler(controller.membershipsForCurrentUser));

// COOP-02 / COOP-03 / COOP-04
router.get(
  '/:id/members',
  authorize('cooperatives.members'),
  validate(schema.cooperativeIdParam, 'params'),
  validate(schema.listMembersSchema, 'query'),
  asyncHandler(controller.listMembers),
);
router.post(
  '/:id/members',
  authorize('cooperatives.members'),
  validate(schema.cooperativeIdParam, 'params'),
  validate(schema.addMemberSchema),
  asyncHandler(controller.addMember),
);
router.post(
  '/:id/members/import',
  authorize('cooperatives.members'),
  importMembersLimiter,
  validate(schema.cooperativeIdParam, 'params'),
  validate(schema.importMembersSchema),
  asyncHandler(controller.importMembers),
);
router.patch(
  '/:id/members/:memberId',
  authorize('cooperatives.members'),
  validate(schema.memberParam, 'params'),
  validate(schema.updateMemberSchema),
  asyncHandler(controller.updateMember),
);
router.get(
  '/:id/overview',
  authorize('cooperatives.read'),
  validate(schema.cooperativeIdParam, 'params'),
  asyncHandler(controller.overview),
);

// COOP-10 (offres groupées) : périmètre V2, routes démontées en V1 (audit H-02).

export default router;
