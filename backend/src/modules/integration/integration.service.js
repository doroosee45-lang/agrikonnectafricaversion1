/**
 * Contrat d'interface du Bloc 1 pour les Blocs 2 et 3 (lecture seule).
 *
 * Les représentations renvoyées ici sont **le** contrat : elles sont stables,
 * versionnées (`contractVersion`) et indépendantes des tables Prisma. Un champ
 * peut être ajouté ; aucun champ n'est renommé ni retiré sans nouvelle version.
 * Aucune donnée personnelle (nom, téléphone, e-mail) n'est exposée : seuls des
 * identifiants stables, des codes traçables et des champs métier.
 */
import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { audit } from '../../shared/audit.js';
import { EVENEMENTS_HORS_INTEGRATION, eventDto } from '../../shared/domainEvents.js';
import { approximate } from '../../shared/geo.js';

export const CONTRACT_VERSION = 1;

const archivedFlag = (row) => ({ archived: Boolean(row.deletedAt), archivedAt: row.deletedAt ?? null });

const traceRead = (req, resource, resourceId) =>
  audit({
    action: 'integration.read',
    resource,
    resourceId,
    req,
    newValue: { service: req.service?.name ?? null },
  });

export const listEvents = async (query) => {
  const { after, limit, types, countryCode, organizationId } = query;
  // P02-MOD-07 (QC-8) — les événements de signalement ne sortent jamais du Bloc 1.
  const items = await prisma.domainEvent.findMany({
    where: {
      sequence: { gt: BigInt(after) },
      type: {
        notIn: [...EVENEMENTS_HORS_INTEGRATION],
        ...(types?.length ? { in: types } : {}),
      },
      ...(countryCode ? { countryCode } : {}),
      ...(organizationId ? { organizationId } : {}),
    },
    orderBy: { sequence: 'asc' },
    take: limit,
  });
  const events = items.map(eventDto);
  return {
    contractVersion: CONTRACT_VERSION,
    items: events,
    // Le consommateur conserve `nextAfter` et le renvoie tel quel au prochain appel.
    nextAfter: events.length ? events[events.length - 1].sequence : after,
    hasMore: events.length === limit,
  };
};

/**
 * Audit M-07 — position d'une exploitation vue par un service consommateur.
 * Exploitation publique (`isPublic`) : position exacte, comme avant.
 * Exploitation privée : position publique déjà calculée si elle existe, sinon
 * arrondi `PUBLIC_COORD_DECIMALS` (≈ 1 km), jamais les coordonnées exactes.
 * `location.precision` (champ ajouté, contrat v1 inchangé) le signale.
 */
export const positionContractuelle = (farm) => {
  if (farm.latitude === null || farm.latitude === undefined || farm.longitude === null || farm.longitude === undefined) {
    return null;
  }
  if (farm.isPublic) return { latitude: farm.latitude, longitude: farm.longitude, precision: 'exact' };
  return {
    latitude: farm.publicLatitude ?? approximate(farm.latitude),
    longitude: farm.publicLongitude ?? approximate(farm.longitude),
    precision: 'approximate',
  };
};

export const getFarm = async (id, req) => {
  const farm = await prisma.farm.findUnique({ where: { id } });
  if (!farm) throw ApiError.notFound('Exploitation introuvable');
  await traceRead(req, 'farms', id);
  return {
    contractVersion: CONTRACT_VERSION,
    id: farm.id,
    organizationId: farm.organizationId,
    slug: farm.slug,
    countryCode: farm.countryCode,
    province: farm.province,
    territory: farm.territory,
    location: positionContractuelle(farm),
    totalAreaHa: farm.totalAreaHa,
    verificationStatus: farm.verificationStatus,
    source: farm.source,
    version: farm.version,
    updatedAt: farm.updatedAt,
    ...archivedFlag(farm),
  };
};

export const getPlot = async (id, req) => {
  const plot = await prisma.plot.findUnique({
    where: { id },
    include: { currentCrop: { select: { id: true, slug: true } } },
  });
  if (!plot) throw ApiError.notFound('Parcelle introuvable');
  await traceRead(req, 'plots', id);
  return {
    contractVersion: CONTRACT_VERSION,
    id: plot.id,
    code: plot.code,
    organizationId: plot.organizationId,
    farmId: plot.farmId,
    countryCode: plot.countryCode,
    province: plot.province,
    // GeoJSON RFC 7946 ([lng, lat]) : directement chargeable dans PostGIS
    // (ST_GeomFromGeoJSON) par le Bloc 2.
    geometryType: plot.geometryType,
    geometry: plot.geometry,
    centroid: plot.latitude !== null && plot.longitude !== null
      ? { latitude: plot.latitude, longitude: plot.longitude }
      : null,
    areaHa: plot.areaHa,
    status: plot.status,
    currentCrop: plot.currentCrop ? { id: plot.currentCrop.id, slug: plot.currentCrop.slug } : null,
    plantingDate: plot.plantingDate,
    source: plot.source,
    version: plot.version,
    updatedAt: plot.updatedAt,
    ...archivedFlag(plot),
  };
};

export const getHarvest = async (id, req) => {
  const production = await prisma.production.findUnique({
    where: { id },
    include: {
      crop: { select: { id: true, slug: true } },
      plot: { select: { id: true, code: true } },
      farm: { select: { id: true, province: true, latitude: true, longitude: true } },
    },
  });
  if (!production) throw ApiError.notFound('Récolte introuvable');
  await traceRead(req, 'productions', id);
  return {
    contractVersion: CONTRACT_VERSION,
    id: production.id,
    lotCode: production.lotCode,
    organizationId: production.organizationId,
    countryCode: production.countryCode,
    origin: {
      farmId: production.farmId,
      plotId: production.plotId,
      plotCode: production.plot?.code ?? null,
      province: production.farm?.province ?? null,
    },
    crop: { id: production.crop.id, slug: production.crop.slug },
    harvestedAt: production.harvestedAt,
    season: production.season,
    quantity: production.quantity,
    unit: production.unit,
    quantityKg: production.quantityKg,
    quality: production.quality,
    source: production.source,
    version: production.version,
    updatedAt: production.updatedAt,
    ...archivedFlag(production),
    /*
     * Pré-remplissage d'une publication (offre Marketplace V2, contrat à terme V5,
     * lot certifié V9) : le module consommateur reprend ces champs sans ressaisie
     * et référence la récolte par `harvestId` + `lotCode`.
     */
    publication: {
      harvestId: production.id,
      lotCode: production.lotCode,
      cropId: production.cropId,
      quantity: production.quantity,
      unit: production.unit,
      quantityKg: production.quantityKg,
      quality: production.quality,
      countryCode: production.countryCode,
      province: production.farm?.province ?? null,
      availableFrom: production.harvestedAt,
    },
  };
};
