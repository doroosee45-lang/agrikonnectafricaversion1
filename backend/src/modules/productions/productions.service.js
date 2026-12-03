/**
 * Exigences CDC couvertes : PROD-01, PROD-02, PROD-03, PROD-04.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { Prisma } from '@prisma/client';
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

  /*
   * Audit M-12 — agrégation EN BASE. Avant : toutes les récoltes du tenant
   * étaient chargées puis cumulées en mémoire (O(n) lignes transférées par
   * appel). Désormais une ligne par (groupe, unité) : `groupBy` Prisma pour
   * culture/parcelle, SQL `date_trunc` paramétré pour mois/année.
   * Chaque ligne : { key, unit, records, quantity, quantityKg, convertible }.
   */
  let lignes;
  if (groupBy === 'crop' || groupBy === 'plot') {
    const champ = groupBy === 'crop' ? 'cropId' : 'plotId';
    const [parUnite, convertibles] = await Promise.all([
      prisma.production.groupBy({
        by: [champ, 'unit'],
        where,
        _count: { _all: true },
        _sum: { quantity: true, quantityKg: true },
      }),
      prisma.production.groupBy({
        by: [champ],
        where: { ...where, quantityKg: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const nbConvertibles = new Map(convertibles.map((g) => [g[champ] ?? null, g._count._all]));
    const dejaCompte = new Set();
    lignes = parUnite.map((g) => {
      const cle = g[champ] ?? null;
      // Le nombre de récoltes convertibles est porté une seule fois par groupe.
      const convertible = dejaCompte.has(cle) ? 0 : (nbConvertibles.get(cle) ?? 0);
      dejaCompte.add(cle);
      return {
        key: cle,
        unit: g.unit,
        records: g._count._all,
        quantity: g._sum.quantity ?? 0,
        quantityKg: g._sum.quantityKg ?? 0,
        convertible,
      };
    });
  } else {
    const format = groupBy === 'month' ? 'YYYY-MM' : 'YYYY';
    const unite = groupBy === 'month' ? 'month' : 'year';
    const conditions = [
      Prisma.sql`organization_id = ${req.tenant.organizationId}`,
      Prisma.sql`deleted_at IS NULL`,
      ...(farmId ? [Prisma.sql`farm_id = ${farmId}`] : []),
      ...(season ? [Prisma.sql`season = ${season}`] : []),
      ...(from ? [Prisma.sql`harvested_at >= ${from}`] : []),
      ...(to ? [Prisma.sql`harvested_at <= ${to}`] : []),
    ];
    const brut = await prisma.$queryRaw`
      SELECT to_char(date_trunc(${unite}, harvested_at), ${format}) AS key,
             unit,
             COUNT(*)::int AS records,
             COALESCE(SUM(quantity), 0)::float8 AS quantity,
             COALESCE(SUM(quantity_kg), 0)::float8 AS "quantityKg",
             COUNT(quantity_kg)::int AS convertible
      FROM productions
      WHERE ${Prisma.join(conditions, ' AND ')}
      GROUP BY 1, 2`;
    lignes = brut;
  }

  // Libellés : une requête par dimension, limitée aux clés présentes.
  const libelles = new Map();
  const cles = [...new Set(lignes.map((l) => l.key).filter(Boolean))];
  if (groupBy === 'crop' && cles.length) {
    const crops = await prisma.crop.findMany({ where: { id: { in: cles } }, select: { id: true, names: true, slug: true } });
    for (const c of crops) libelles.set(c.id, c.names?.fr ?? c.slug ?? c.id);
  } else if (groupBy === 'plot' && cles.length) {
    const plots = await prisma.plot.findMany({ where: { id: { in: cles } }, select: { id: true, name: true } });
    for (const p of plots) libelles.set(p.id, p.name);
  }

  const buckets = new Map();
  for (const ligne of lignes) {
    const key = groupBy === 'plot' ? (ligne.key ?? 'unassigned') : ligne.key;
    const label = groupBy === 'plot' && ligne.key === null
      ? 'Sans parcelle'
      : (libelles.get(ligne.key) ?? key);
    const current = buckets.get(key) ?? {
      key,
      label,
      records: 0,
      quantityKg: 0,
      convertibleRecords: 0,
      units: {},
    };
    current.records += ligne.records;
    current.units[ligne.unit] = (current.units[ligne.unit] ?? 0) + ligne.quantity;
    current.quantityKg = Math.round((current.quantityKg + ligne.quantityKg) * 1000) / 1000;
    current.convertibleRecords += ligne.convertible;
    buckets.set(key, current);
  }

  const series = [...buckets.values()].sort((a, b) => b.records - a.records);

  const totalKg = series.reduce((acc, s) => acc + s.quantityKg, 0);

  return {
    groupBy,
    filters: { farmId: farmId ?? null, season: season ?? null, from: from ?? null, to: to ?? null },
    totals: {
      records: series.reduce((acc, s) => acc + s.records, 0),
      quantityKg: Math.round(totalKg * 1000) / 1000,
      // Explicitement exposé : les unités non convertibles ne sont pas
      // additionnées dans quantityKg (P3 — pas de total trompeur).
      recordsWithoutKg: series.reduce((acc, s) => acc + s.records - s.convertibleRecords, 0),
    },
    series,
    source: 'declared',
  };
};
