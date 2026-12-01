/**
 * Exigences CDC couvertes : FARM-01, FARM-02, FARM-03, FARM-04.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { prisma } from '../../config/prisma.js';
import { withTransaction } from '../../shared/transaction.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { resolveId } from '../../shared/ids.js';
import { uniqueSlug } from '../../shared/slug.js';
import { paginationArgs, orderBy, textFilter } from '../../shared/pagination.js';
import { pointGeoJson, approximate, isValidCoordinate } from '../../shared/geo.js';
import { assertOwnership } from '../../middleware/tenant.js';
import { audit } from '../../shared/audit.js';
import { DOMAIN_EVENTS, publishDomainEvent } from '../../shared/domainEvents.js';

/** Champs non personnels transmis aux Blocs 2/3 (position publique uniquement). */
const farmEventPayload = (farm) => ({
  slug: farm.slug,
  province: farm.province,
  totalAreaHa: farm.totalAreaHa,
  publicLatitude: farm.publicLatitude,
  publicLongitude: farm.publicLongitude,
  isPublic: farm.isPublic,
  version: farm.version,
});

const PUBLIC_SELECT = {
  id: true,
  name: true,
  slug: true,
  previousSlugs: true,
  description: true,
  countryCode: true,
  province: true,
  territory: true,
  sector: true,
  village: true,
  publicLatitude: true,
  publicLongitude: true,
  totalAreaHa: true,
  workers: true,
  capacity: true,
  foundedYear: true,
  isPublic: true,
  viewCount: true,
  verificationStatus: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
};

/** Position publique approximative (MAP-04) : jamais la coordonnée exacte. */
const publicCoords = (latitude, longitude, visibility) => {
  if (!isValidCoordinate(latitude, longitude)) return { lat: null, lng: null };
  const mode = visibility?.location ?? 'approximate';
  if (mode === 'private') return { lat: null, lng: null };
  if (mode === 'exact') return { lat: Number(latitude), lng: Number(longitude) };
  return {
    lat: approximate(latitude, env.PUBLIC_COORD_DECIMALS),
    lng: approximate(longitude, env.PUBLIC_COORD_DECIMALS),
  };
};

export const list = async (query, req) => {
  const { page, limit, sort, order, search, countryCode, province, cropId, archived } = query;

  const where = {
    organizationId: req.tenant.organizationId,
    ...(archived === 'true' ? { NOT: { deletedAt: null } } : { deletedAt: null }),
    ...(countryCode ? { countryCode } : {}),
    ...(province ? { province } : {}),
    ...(search ? { name: textFilter(search) } : {}),
    ...(cropId ? { crops: { some: { cropId } } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.farm.findMany({
      where,
      ...paginationArgs({ page, limit }),
      orderBy: orderBy(sort, order, ['createdAt', 'updatedAt', 'name']),
      include: {
        crops: { select: { crop: { select: { id: true, slug: true, names: true } } } },
        _count: { select: { plots: true } },
      },
    }),
    prisma.farm.count({ where }),
  ]);

  return { items, total, page, limit };
};

export const getOne = async (id, req) => {
  const farm = await prisma.farm.findUnique({
    where: { id },
    include: {
      crops: { select: { crop: true } },
      plots: { where: { deletedAt: null }, select: { id: true, name: true, areaHa: true, status: true, currentCropId: true } },
      media: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
    },
  });

  return assertOwnership(farm, req.tenant.organizationId, 'Exploitation');
};

/** FARM-04 : contrôle de cohérence superficie totale vs somme des parcelles. */
const areaWarning = async (farmId, totalAreaHa) => {
  if (!totalAreaHa) return null;
  const plots = await prisma.plot.findMany({
    where: { farmId, deletedAt: null },
    select: { areaHa: true },
  });
  const sum = plots.reduce((acc, p) => acc + (p.areaHa ?? 0), 0);
  if (sum === 0) return null;
  const gap = Math.abs(sum - totalAreaHa);
  if (gap < totalAreaHa * 0.1) return null;
  return {
    code: 'AREA_MISMATCH',
    message: `La somme des parcelles (${sum.toFixed(2)} ha) diffère de la superficie déclarée (${totalAreaHa} ha).`,
    plotsAreaHa: Math.round(sum * 100) / 100,
    declaredAreaHa: totalAreaHa,
    // Alerte, jamais blocage (FARM-04)
    blocking: false,
  };
};

/** `db` : client Prisma, transactionnel quand l'opération est idempotente (`middleware/idempotency.js`). */
export const create = async (payload, req, db = prisma) => {
  const { cropIds = [], visibility = {}, ...data } = payload;

  if ((data.latitude && !isValidCoordinate(data.latitude, data.longitude)) ||
      (data.longitude && !isValidCoordinate(data.latitude, data.longitude))) {
    throw ApiError.badRequest('Coordonnées géographiques invalides');
  }

  const slug = await uniqueSlug(data.name, async (candidate) =>
    Boolean(await prisma.farm.findUnique({ where: { slug: candidate } })),
  );

  const { lat, lng } = publicCoords(data.latitude, data.longitude, visibility);

  const farm = await db.farm.create({
    data: {
      id: resolveId(payload.id),
      organizationId: req.tenant.organizationId,
      name: data.name,
      farmType: data.farmType,
      slug,
      description: data.description ?? null,
      countryCode: data.countryCode,
      province: data.province ?? null,
      territory: data.territory ?? null,
      sector: data.sector ?? null,
      village: data.village ?? null,
      managerName: data.managerName ?? null,
      photos: data.photos ?? [],
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      location:
        data.latitude !== undefined && data.longitude !== undefined
          ? pointGeoJson(data.latitude, data.longitude)
          : undefined,
      publicLatitude: lat,
      publicLongitude: lng,
      totalAreaHa: data.totalAreaHa ?? null,
      workers: data.workers ?? null,
      capacity: data.capacity ?? null,
      foundedYear: data.foundedYear ?? null,
      visibility,
      createdBy: req.user.id,
      ...(cropIds.length
        ? { crops: { create: cropIds.map((cropId) => ({ cropId })) } }
        : {}),
    },
    include: { crops: { select: { crop: true } } },
  });

  await audit({
    db,
    actorId: req.user.id,
    action: 'farm.create',
    resource: 'farms',
    resourceId: farm.id,
    req,
    newValue: { name: data.name, slug, countryCode: farm.countryCode, province: farm.province },
  });

  await publishDomainEvent({
    db,
    type: DOMAIN_EVENTS.FARM_CREATED,
    aggregateType: 'farm',
    aggregateId: farm.id,
    organizationId: farm.organizationId,
    countryCode: farm.countryCode,
    actorId: req.user.id,
    payload: farmEventPayload(farm),
  });

  return { farm, warnings: await areaWarning(farm.id, farm.totalAreaHa) };
};

export const update = async (id, payload, req) => {
  const existing = assertOwnership(
    await prisma.farm.findUnique({ where: { id } }),
    req.tenant.organizationId,
    'Exploitation',
  );

  const { cropIds, visibility, ...data } = payload;
  const nextVisibility = visibility ?? existing.visibility ?? {};
  const nextLat = data.latitude ?? existing.latitude;
  const nextLng = data.longitude ?? existing.longitude;
  const { lat, lng } = publicCoords(nextLat, nextLng, nextVisibility);

  const updateData = {
    ...data,
    // H-06 : la position publique est TOUJOURS recalculée. En mode `private`
    // (ou sans coordonnée valide) elle est effacée : l'ancienne position ne doit
    // plus être servie par /public/map ni /public/farms/:slug.
    publicLatitude: lat,
    publicLongitude: lng,
    ...(visibility ? { visibility } : {}),
    ...(data.latitude !== undefined || data.longitude !== undefined
      ? {
          location:
            nextLat !== null && nextLng !== null
              ? pointGeoJson(nextLat, nextLng)
              : undefined,
        }
      : {}),
    version: { increment: 1 },
  };

  // Le slug suit le nom tant que le profil n'est pas publié (PUB-02);
  // ensuite on conserve l'ancien pour la redirection.
  if (data.name && data.name !== existing.name) {
    const newSlug = await uniqueSlug(data.name, async (candidate) =>
      candidate !== existing.slug && Boolean(await prisma.farm.findUnique({ where: { slug: candidate } })),
    );
    if (newSlug !== existing.slug) {
      updateData.slug = newSlug;
      if (existing.isPublic) updateData.previousSlugs = { set: [...existing.previousSlugs, existing.slug] };
    }
  }

  // NFR-03 — exploitation, cultures, audit et événement : tout ou rien.
  const farm = await withTransaction(async (tx) => {
    if (cropIds) {
      await tx.farmCrop.deleteMany({ where: { farmId: id } });
      if (cropIds.length) {
        await tx.farmCrop.createMany({ data: cropIds.map((cropId) => ({ farmId: id, cropId })) });
      }
    }
    const updated = await tx.farm.update({
      where: { id },
      data: updateData,
      include: { crops: { select: { crop: true } } },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'farm.update',
      resource: 'farms',
      resourceId: id,
      req,
      oldValue: {
        name: existing.name,
        totalAreaHa: existing.totalAreaHa,
        countryCode: existing.countryCode,
        province: existing.province,
        latitude: existing.latitude,
        longitude: existing.longitude,
      },
      newValue: payload,
    });

    await publishDomainEvent({
      db: tx,
      type: DOMAIN_EVENTS.FARM_UPDATED,
      aggregateType: 'farm',
      aggregateId: id,
      organizationId: updated.organizationId,
      countryCode: updated.countryCode,
      actorId: req.user.id,
      payload: { ...farmEventPayload(updated), changedFields: Object.keys(payload) },
    });

    return updated;
  });

  return { farm, warnings: await areaWarning(id, farm.totalAreaHa) };
};

/** PLOT-04 / FARM : archivage logique, jamais de suppression physique. */
export const archive = async (id, req) => {
  const farm = assertOwnership(
    await prisma.farm.findUnique({ where: { id } }),
    req.tenant.organizationId,
    'Exploitation',
  );

  await withTransaction(async (tx) => {
    await tx.farm.update({
      where: { id },
      data: { deletedAt: new Date(), isPublic: false, version: { increment: 1 } },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'farm.archive',
      resource: 'farms',
      resourceId: id,
      req,
      oldValue: { name: farm.name },
    });

    await publishDomainEvent({
      db: tx,
      type: DOMAIN_EVENTS.FARM_ARCHIVED,
      aggregateType: 'farm',
      aggregateId: id,
      organizationId: farm.organizationId,
      countryCode: farm.countryCode,
      actorId: req.user.id,
      payload: { slug: farm.slug },
    });
  });

  return { archived: true };
};

/**
 * PUB-01/05 : publication du profil public.
 * Un compte non vérifié ne peut pas publier (AUTH-02/03).
 */
export const publish = async (id, isPublic, req) => {
  const farm = assertOwnership(
    await prisma.farm.findUnique({ where: { id } }),
    req.tenant.organizationId,
    'Exploitation',
  );

  if (isPublic && !req.user.emailConfirmed && !req.user.phoneVerified) {
    throw ApiError.forbidden(
      'Vérifie ton téléphone ou ton email avant de publier ton profil public',
    );
  }

  const updated = await withTransaction(async (tx) => {
    const row = await tx.farm.update({
      where: { id },
      data: { isPublic, version: { increment: 1 } },
      select: PUBLIC_SELECT,
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: isPublic ? 'farm.publish' : 'farm.unpublish',
      resource: 'farms',
      resourceId: id,
      req,
    });

    await publishDomainEvent({
      db: tx,
      type: DOMAIN_EVENTS.FARM_VISIBILITY_CHANGED,
      aggregateType: 'farm',
      aggregateId: id,
      organizationId: farm.organizationId,
      countryCode: farm.countryCode,
      actorId: req.user.id,
      payload: { slug: farm.slug, isPublic },
    });

    return row;
  });

  return { farm: updated, publicUrl: `/farm/${farm.slug}` };
};
