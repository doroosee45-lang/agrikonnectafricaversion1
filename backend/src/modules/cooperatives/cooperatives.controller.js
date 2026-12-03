import * as service from './cooperatives.service.js';
import { success, paginated } from '../../shared/http/response.js';

export const getCurrent = async (req, res) => success(res, await service.getCurrent(req));

export const membershipsForCurrentUser = async (req, res) =>
  success(res, await service.membershipsForCurrentUser(req));

export const updateCurrent = async (req, res) =>
  success(res, await service.updateCurrent(req.body, req), { message: 'Coopérative mise à jour' });

export const listMembers = async (req, res) => {
  const { items, total, page, limit } = await service.listMembers(req.params.id, req.query, req);
  return paginated(res, items, { page, limit, total });
};

// H-01 — réponse uniforme : n'indique jamais si le compte visé existe.
export const addMember = async (req, res) => {
  const resultat = await service.addMember(req.params.id, req.body, req);
  return success(res, resultat, { status: 202, message: resultat.message });
};

export const updateMember = async (req, res) =>
  success(
    res,
    await service.updateMember(req.params.id, req.params.memberId, req.body, req),
    { message: 'Membre mis à jour' },
  );

export const importMembers = async (req, res) =>
  success(res, await service.importMembers(req.params.id, req.body, req), {
    message: service.MESSAGE_TRAITEMENT_UNIFORME,
  });

export const overview = async (req, res) => success(res, await service.overview(req.params.id, req));
