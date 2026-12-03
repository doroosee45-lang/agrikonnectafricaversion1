import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { resolveTenant } from '../../middleware/tenant.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { siteContactLimiter, siteContactPerEmailLimiter } from '../../middleware/rateLimit.js';
import { asyncHandler } from '../../shared/http/asyncHandler.js';
import { created, success } from '../../shared/http/response.js';
import { CONTACT_SUBJECTS, siteContactSchema } from '../public/public.schema.js';
import * as service from './contact.service.js';

/**
 * Contact direct AgriKonnect Africa.
 *
 * Public  : POST /public/contact — aucune authentification ; limiteur par IP
 *           AVANT la validation (un flot de requêtes invalides est aussi
 *           compté), limiteur par e-mail APRÈS (adresse normalisée par Zod).
 * Admin   : /admin/contact-messages — authentification, organisation active,
 *           permission `admin.contact` (SUPER_ADMIN, ADMIN) vérifiée côté serveur.
 */
export const publicContactRoutes = Router();

publicContactRoutes.post(
  '/',
  siteContactLimiter,
  validate(siteContactSchema),
  siteContactPerEmailLimiter,
  asyncHandler(async (req, res) => created(
    res,
    await service.submitContactMessage(req.body, req),
    { message: 'Message bien reçu. L’équipe AgriKonnect Africa vous répondra par e-mail.' },
  )),
);

const STATUTS = ['NEW', 'READ', 'ARCHIVED'];

const adminListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(STATUTS).optional(),
  subject: z.enum(CONTACT_SUBJECTS).optional(),
});

const idParam = z.object({ id: z.string().uuid() });
const statusBody = z.object({ status: z.enum(STATUTS) });

export const adminContactRoutes = Router();
adminContactRoutes.use(authenticate, resolveTenant);

adminContactRoutes.get(
  '/',
  authorize('admin.contact'),
  validate(adminListQuery, 'query'),
  asyncHandler(async (req, res) => {
    const result = await service.listContactMessages(req.query);
    return success(res, result.items, {
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
        unread: result.unread,
      },
    });
  }),
);

adminContactRoutes.patch(
  '/:id',
  authorize('admin.contact'),
  validate(idParam, 'params'),
  validate(statusBody),
  asyncHandler(async (req, res) => success(
    res,
    await service.updateContactMessageStatus(req.params.id, req.body.status, req),
    { message: 'Message mis à jour' },
  )),
);
