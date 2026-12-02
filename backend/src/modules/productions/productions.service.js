/**
 * Exigences CDC couvertes : PROD-01, PROD-02, PROD-03, PROD-04.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { resolveId } from '../../shared/ids.js';
import { toKilograms, isConvertible } from '../../shared/units.js';
import { paginationArgs, orderBy } from '../../shared/pagination.js';
import { assertOwnership } from '../../middleware/tenant.js';
import { audit } from '../../shared/audit.js';
import { withTransaction } from '../../shared/transaction.js';
import { DOMAIN_EVENTS, publishDomainEvent } from '../../shared/domainEvents.js';
import { lotCode } from '../../shared/traceCodes.js';

/** Champs non personnels transmis aux Blocs 2/3 (V2 offre, V5 contrat, V9 lot). */
const harvestEventPayload = (p) => ({
  lotCode: p.lotCode,
  farmId: p.farmId,
  plotId: p.plotId,
  cropId: p.cropId,
  harvestedAt: p.harvestedAt,
  season: p.season,
  quantity: p.quantity,
  unit: p.unit,
  quantityKg: p.quantityKg,
  quality: p.quality,
  version: p.version,
});

const assertFarm = async (farmId, organizationId) => {
  const farm = await prisma.farm.findUnique({ where: { id: farmId } });
  return assertOwnership(farm, organizationId, 'Exploitation');
};

/**
 * Origine d'une récolte : l'exploitation et la parcelle appartiennent au tenant,
 * et la parcelle appartient à l'exploitation.
 */
const assertOrigin = async ({ farmId, plotId }, organizationId) => {
  const farm = await assertFarm(farmId, organizationId);
  if (plotId) {
    const plot = await prisma.plot.findUnique({ where: { id: plotId } });
    const owned = assertOwnership(plot, organizationId, 'Parcelle');
    if (owned.farmId !== farmId) {
      throw ApiError.badRequest('La parcelle n\'appartient pas à cette exploitation');
    }
  }
  return farm;
};

/**
 * PROD-02 : conversion via le référentiel d'unités. Si l'unité locale n'est
 * pas convertible, `quantityKg` reste null — on n'invente jamais de valeur.
 */
const resolveQuantityKg = async ({ cropId, unit, quantity }) => {
  const crop = await prisma.crop.findUnique({ where: { id: cropId }, select: { units: true } });
  const overrides = {
    ...((crop?.units && typeof crop.units === 'object' ? crop.units : {}) ?? {}),
    sac_50kg: 50,
    sac_100kg: 100,
  };
  const normalizedUnit = unit === 'KG' ? 'kg' : unit === 'TONNE' ? 'tonne' : unit;
  const kg = toKilograms(quantity, normalizedUnit, overrides);
  return {
    quantityKg: kg,
    convertible: isConvertible(normalizedUnit, overrides),
  };
};

export const list = async (query, req) => {
  const { page, limit, sort, order, farmId, plotId, cropId, season, from, to } = query;

  const where = {
    organizationId: req.tenant.organizationId,
    deletedAt: null,
    ...(farmId ? { farmId } : {}),
    ...(plotId ? { plotId } : {}),
    ...(cropId ? { cropId } : {}),
    ...(season ? { season } : {}),
    ...(from || to
      ? { harvestedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.production.findMany({
      where,
      ...paginationArgs({ page, limit }),
      orderBy: orderBy(sort, order, ['harvestedAt', 'createdAt']),
      include: {
        crop: { select: { id: true, slug: true, names: true } },
        plot: { select: { id: true, name: true, areaHa: true } },
        farm: { select: { id: true, name: true } },
      },
    }),
    prisma.production.count({ where }),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      yieldPerHa: item.plot?.areaHa > 0 ? item.quantity / item.plot.areaHa : null,
      // PROD-05 — seules les récoltes déclarées par l'utilisateur sont éditables.
      canEdit: item.source === 'declared' && item.createdBy === req.user.id,
    })),
    total,
    page,
    limit,
  };
};

export const getOne = async (id, req) => {
  const production = await prisma.production.findUnique({
    where: { id },
    include: { crop: true, plot: { select: { id: true, name: true, areaHa: true } }, farm: { select: { id: true, name: true } } },
  });
  const owned = assertOwnership(production, req.tenant.organizationId, 'Production');
  return {
    ...owned,
    yieldPerHa: owned.plot?.areaHa > 0 ? owned.quantity / owned.plot.areaHa : null,
    canEdit: owned.source === 'declared' && owned.createdBy === req.user.id,
  };
};

/** `db` : client Prisma, transactionnel quand l'opération est idempotente (`middleware/idempotency.js`). */
export const create = async (payload, req, db = prisma) => {
  const farm = await assertOrigin(payload, req.tenant.organizationId);
  const dateSaisie = payload.harvestDate ?? payload.harvestedAt;
  const harvestedAt = dateSaisie instanceof Date ? dateSaisie : new Date(dateSaisie);
  if (Number.isNaN(harvestedAt.getTime())) {
    throw ApiError.badRequest('Date de récolte invalide');
  }
  const season = payload.season ?? String(harvestedAt.getUTCFullYear());
  const quality = payload.qualityGrade ?? payload.quality ?? null;

  const crop = await prisma.crop.findFirst({ where: { id: payload.cropId, deletedAt: null } });
  if (!crop) throw ApiError.badRequest('Culture inconnue dans le référentiel');

  const { quantityKg, convertible } = await resolveQuantityKg(payload);

  const production = await db.production.create({
    data: {
      id: resolveId(payload.id),
      lotCode: lotCode(farm.countryCode, harvestedAt),
      organizationId: req.tenant.organizationId,
      countryCode: farm.countryCode,
      farmId: payload.farmId,
      plotId: payload.plotId ?? null,
      cropId: payload.cropId,
      harvestedAt,
      season,
      quantity: payload.quantity,
      unit: payload.unit,
      quantityKg,
      quality,
      lossesQuantity: payload.lossesQuantity ?? null,
      observations: payload.observations ?? null,
      destination: payload.destination ?? null,
      source: 'declared', // PROD-04
      createdBy: req.user.id,
    },
    include: { crop: { select: { id: true, slug: true, names: true } } },
  });

  await audit({
    db,
    actorId: req.user.id,
    action: 'production.create',
    resource: 'productions',
    resourceId: production.id,
    req,
    newValue: {
      lotCode: production.lotCode,
      plotId: production.plotId,
      cropId: payload.cropId,
      quantity: payload.quantity,
      unit: payload.unit,
      season,
    },
  });

  await publishDomainEvent({
    db,
    type: DOMAIN_EVENTS.HARVEST_DECLARED,
    aggregateType: 'harvest',
    aggregateId: production.id,
    organizationId: production.organizationId,
    countryCode: production.countryCode,
    actorId: req.user.id,
    payload: harvestEventPayload(production),
  });

  const plot = payload.plotId
    ? await prisma.plot.findUnique({ where: { id: payload.plotId }, select: { areaHa: true } })
    : null;
  return {
    production,
    computed: { yieldPerHa: plot?.areaHa > 0 ? payload.quantity / plot.areaHa : null },
    conversion: {
      quantityKg,
      convertible,
      message: convertible
        ? null
        : `L'unité « ${payload.unit} » n'est pas convertible en kg dans le référentiel : la valeur est conservée telle quelle.`,
    },
  };
};

export const update = async (id, payload, req) => {
  const existing = assertOwnership(
    await prisma.production.findUnique({ where: { id } }),
    req.tenant.organizationId,
    'Production',
  );
  if (existing.source !== 'declared' || existing.createdBy !== req.user.id) {
    throw ApiError.forbidden('Seules vos récoltes déclarées peuvent être modifiées');
  }

  /*
   * Isolation tenant : un changement d'exploitation, de parcelle ou de culture
   * est revalidé comme à la création. Sans ce contrôle, une récolte pouvait
   * être rattachée à l'exploitation ou à la parcelle d'une autre organisation.
   */
  let territory = {};
  if (payload.farmId !== undefined || payload.plotId !== undefined) {
    const farmId = payload.farmId ?? existing.farmId;
    const plotId = payload.plotId !== undefined ? payload.plotId : existing.plotId;
    const farm = await assertOrigin({ farmId, plotId }, req.tenant.organizationId);
    territory = { countryCode: farm.countryCode };
  }
  if (payload.cropId) {
    const crop = await prisma.crop.findFirst({ where: { id: payload.cropId, deletedAt: null } });
    if (!crop) throw ApiError.badRequest('Culture inconnue dans le référentiel');
  }

  const merged = {
    cropId: payload.cropId ?? existing.cropId,
    unit: payload.unit ?? existing.unit,
    quantity: payload.quantity ?? existing.quantity,
  };

  const { quantityKg } = await resolveQuantityKg(merged);
  const {
    harvestDate,
    qualityGrade,
    ...updateFields
  } = payload;
  if (harvestDate !== undefined) updateFields.harvestedAt = harvestDate;
  if (qualityGrade !== undefined) updateFields.quality = qualityGrade;

  // PROD-04 : toute modification est historisée (audit) et conserve la provenance.
  // NFR-03 : récolte, audit et événement sont écrits ensemble ou pas du tout.
  return withTransaction(async (tx) => {
    const updated = await tx.production.update({
      where: { id },
      data: { ...updateFields, ...territory, quantityKg, version: { increment: 1 } },
      include: { crop: { select: { id: true, slug: true, names: true } } },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'production.update',
      resource: 'productions',
      resourceId: id,
      req,
      oldValue: {
        quantity: existing.quantity,
        unit: existing.unit,
        cropId: existing.cropId,
        quality: existing.quality,
        farmId: existing.farmId,
        plotId: existing.plotId,
      },
      newValue: payload,
    });

    await publishDomainEvent({
      db: tx,
      type: DOMAIN_EVENTS.HARVEST_UPDATED,
      aggregateType: 'harvest',
      aggregateId: id,
      organizationId: updated.organizationId,
      countryCode: updated.countryCode,
      actorId: req.user.id,
      payload: { ...harvestEventPayload(updated), changedFields: Object.keys(payload) },
    });

    return updated;
  });
};

export const archive = async (id, req) => {
  const existing = assertOwnership(
    await prisma.production.findUnique({ where: { id } }),
    req.tenant.organizationId,
    'Production',
  );
  await withTransaction(async (tx) => {
    await tx.production.update({
      where: { id },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    await audit({ db: tx, actorId: req.user.id, action: 'production.archive', resource: 'productions', resourceId: id, req });
    await publishDomainEvent({
      db: tx,
      type: DOMAIN_EVENTS.HARVEST_ARCHIVED,
      aggregateType: 'harvest',
      aggregateId: id,
      organizationId: existing.organizationId,
      countryCode: existing.countryCode,
      actorId: req.user.id,
      payload: { lotCode: existing.lotCode, plotId: existing.plotId, farmId: existing.farmId },
    });
  });
  return { archived: true };
};

/**
 * PROD-03 — statistiques issues d'agrégations réelles (CDC P3 : aucun chiffre inventé).
 * Chaque valeur renvoyée est calculable par une requête sur `productions`.
 */
export const stats = async (query, req) => {
  const { groupBy, farmId, season, from, to } = query;

  const where = {
    organizationId: req.tenant.organizationId,
    deletedAt: null,
    ...(farmId ? { farmId } : {}),
    ...(season ? { season } : {}),
    ...(from || to
      ? { harvestedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };

  const rows = await prisma.production.findMany({
    where,
    select: {
      cropId: true,
      plotId: true,
      harvestedAt: true,
      quantity: true,
      quantityKg: true,
      unit: true,
      crop: { select: { names: true, slug: true } },
      plot: { select: { name: true } },
    },
  });

  const buckets = new Map();

  for (const row of rows) {
    let key;
    let label;

    if (groupBy === 'crop') {
      key = row.cropId;
      label = row.crop?.names?.fr ?? row.crop?.slug ?? row.cropId;
    } else if (groupBy === 'plot') {
      key = row.plotId ?? 'unassigned';
      label = row.plot?.name ?? 'Sans parcelle';
    } else {
      const date = new Date(row.harvestedAt);
      key = groupBy === 'month'
        ? `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
        : String(date.getUTCFullYear());
      label = key;
    }

    const current = buckets.get(key) ?? {
      key,
      label,
      records: 0,
      quantityKg: 0,
      convertibleRecords: 0,
      units: {},
    };

    current.records += 1;
    current.units[row.unit] = (current.units[row.unit] ?? 0) + row.quantity;
    if (row.quantityKg !== null) {
      current.quantityKg = Math.round((current.quantityKg + row.quantityKg) * 1000) / 1000;
      current.convertibleRecords += 1;
    }
    buckets.set(key, current);
  }

  const series = [...buckets.values()].sort((a, b) => b.records - a.records);

  const totalKg = series.reduce((acc, s) => acc + s.quantityKg, 0);

  return {
    groupBy,
    filters: { farmId: farmId ?? null, season: season ?? null, from: from ?? null, to: to ?? null },
    totals: {
      records: rows.length,
      quantityKg: Math.round(totalKg * 1000) / 1000,
      // Explicitement exposé : les unités non convertibles ne sont pas
      // additionnées dans quantityKg (P3 — pas de total trompeur).
      recordsWithoutKg: rows.length - rows.filter((r) => r.quantityKg !== null).length,
    },
    series,
    source: 'declared',
  };
};
