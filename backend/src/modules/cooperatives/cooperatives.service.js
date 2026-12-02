/**
 * Exigences CDC couvertes : COOP-01, COOP-02, COOP-03, COOP-04, COOP-05.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { assertOwnership } from '../../middleware/tenant.js';
import { paginationArgs, orderBy, textFilter } from '../../shared/pagination.js';
import { audit } from '../../shared/audit.js';

/**
 * COOP-01 → COOP-05.
 * Règle centrale (COOP-05 / §3.3) : le membre garde la propriété de ses données.
 * La coopérative n'accède qu'aux données explicitement autorisées via
 * `consentScopes` (profile, plots, productions, soil).
 */

const assertCooperative = async (cooperativeId, organizationId) => {
  const cooperative = await prisma.cooperative.findUnique({
    where: { id: cooperativeId },
    include: { organization: true },
  });
  if (!cooperative || cooperative.deletedAt) throw ApiError.notFound('Coopérative introuvable');
  // Seule l'organisation propriétaire (tenant) peut administrer la coopérative
  if (cooperative.organizationId !== organizationId) throw ApiError.notFound('Coopérative introuvable');
  return cooperative;
};

export const getCurrent = async (req) => {
  const organizationId = req.tenant.organizationId;

  const cooperative = await prisma.cooperative.findUnique({
    where: { organizationId },
    include: {
      organization: true,
      _count: { select: { members: true } },
    },
  });

  if (!cooperative) throw ApiError.notFound('Aucune coopérative pour cette organisation');
  return cooperative;
};

export const membershipsForCurrentUser = async (req) => {
  const memberships = await prisma.cooperativeMember.findMany({
    where: { memberUserId: req.user.id },
    orderBy: { updatedAt: 'desc' },
  });
  if (memberships.length === 0) return [];

  const cooperatives = await prisma.cooperative.findMany({
    where: { id: { in: [...new Set(memberships.map((membership) => membership.cooperativeId))] }, deletedAt: null },
    select: { id: true, organizationId: true },
  });
  const organizations = cooperatives.length
    ? await prisma.organization.findMany({
        where: { id: { in: [...new Set(cooperatives.map((cooperative) => cooperative.organizationId))] }, deletedAt: null },
        select: { id: true, name: true, slug: true, countryCode: true, province: true },
      })
    : [];
  const cooperativeById = new Map(cooperatives.map((cooperative) => [cooperative.id, cooperative]));
  const organizationById = new Map(organizations.map((organization) => [organization.id, organization]));

  return memberships.flatMap((membership) => {
    const cooperative = cooperativeById.get(membership.cooperativeId);
    const organization = cooperative ? organizationById.get(cooperative.organizationId) : null;
    if (!cooperative || !organization) return [];
    return [{
      id: membership.id,
      status: membership.status,
      joinedAt: membership.joinedAt,
      consentScopes: membership.consentScopes,
      cooperative: {
        id: cooperative.id,
        organizationId: cooperative.organizationId,
        organization,
      },
    }];
  });
};

export const updateCurrent = async (payload, req) => {
  const cooperative = await assertCooperative(
    (await getCurrent(req)).id,
    req.tenant.organizationId,
  );

  // Audit M3 (2026-12-02) — modification et trace d'audit atomiques.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cooperative.update({
      where: { id: cooperative.id },
      data: {
        ...(payload.legalStatus !== undefined ? { legalStatus: payload.legalStatus } : {}),
        ...(payload.foundedYear !== undefined ? { foundedYear: payload.foundedYear } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.province !== undefined ? { province: payload.province } : {}),
        ...(payload.territory !== undefined ? { territory: payload.territory } : {}),
      },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'cooperative.update',
      resource: 'cooperatives',
      resourceId: cooperative.id,
      req,
      newValue: payload,
    });

    return updated;
  });
};

export const listMembers = async (cooperativeId, query, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);
  const { page, limit, sort, order, status, search } = query;

  const where = {
    cooperativeId,
    ...(status ? { status } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.cooperativeMember.findMany({
      where,
      ...paginationArgs({ page, limit }),
      orderBy: orderBy(sort, order, ['createdAt', 'joinedAt']),
    }),
    prisma.cooperativeMember.count({ where }),
  ]);

  // Enrichissement contrôlé : identité minimale du membre
  const userIds = items.map((m) => m.memberUserId);
  const profiles = await prisma.profile.findMany({
    where: { id: { in: userIds } },
    select: { id: true, firstName: true, lastName: true, phone: true, email: true },
  });
  const byId = new Map(profiles.map((p) => [p.id, p]));

  const enriched = items
    .map((m) => {
      const profile = byId.get(m.memberUserId);
      const label = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
      return {
        id: m.id,
        memberUserId: m.memberUserId,
        memberName: label || null,
        // Contacts masqués par défaut (P6) : visibles seulement si le membre
        // a autorisé la portée 'profile'
        contact: m.consentScopes.includes('profile')
          ? { phone: profile?.phone ?? null, email: profile?.email ?? null }
          : null,
        status: m.status,
        joinedAt: m.joinedAt,
        consentScopes: m.consentScopes,
      };
    })
    .filter((m) => !search || (m.memberName ?? '').toLowerCase().includes(search.toLowerCase()));

  return { items: enriched, total, page, limit };
};

export const addMember = async (cooperativeId, payload, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const profile = await prisma.profile.findFirst({
    where: {
      OR: [{ email: payload.identifier.toLowerCase() }, { phone: payload.identifier }],
      deletedAt: null,
    },
  });

  if (!profile) {
    throw ApiError.notFound(
      'Aucun compte AGRIKONNECT pour cet email/téléphone. Le membre doit d\'abord créer son compte.',
    );
  }

  const existing = await prisma.cooperativeMember.findUnique({
    where: { cooperativeId_memberUserId: { cooperativeId, memberUserId: profile.id } },
  });
  if (existing) throw ApiError.conflict('Ce producteur est déjà membre ou invité');

  // COOP-02 : invitation avec consentement enregistré.
  // Audit M3 (2026-12-02) — invitation et trace d'audit atomiques.
  return prisma.$transaction(async (tx) => {
    const member = await tx.cooperativeMember.create({
      data: {
        cooperativeId,
        memberUserId: profile.id,
        status: 'INVITED',
        consentScopes: payload.consentScopes,
        invitedBy: req.user.id,
        joinedAt: payload.joinedAt ?? null,
        consentRecordedAt: new Date(),
      },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'cooperative.member.invite',
      resource: 'cooperative_members',
      resourceId: member.id,
      req,
      newValue: { cooperativeId, memberUserId: profile.id, consentScopes: payload.consentScopes },
    });

    return member;
  });
};

export const updateMember = async (cooperativeId, memberId, payload, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const member = await prisma.cooperativeMember.findUnique({ where: { id: memberId } });
  if (!member || member.cooperativeId !== cooperativeId) {
    throw ApiError.notFound('Membre introuvable');
  }

  // Audit M3 (2026-12-02) — modification et trace d'audit (retrait) atomiques.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cooperativeMember.update({
      where: { id: memberId },
      data: {
        ...(payload.status ? { status: payload.status } : {}),
        ...(payload.consentScopes ? { consentScopes: payload.consentScopes, consentRecordedAt: new Date() } : {}),
        ...(payload.status === 'ACTIVE' && !member.joinedAt ? { joinedAt: new Date() } : {}),
      },
    });

    if (payload.status === 'REMOVED') {
      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'cooperative.member.remove',
        resource: 'cooperative_members',
        resourceId: memberId,
        req,
      });
    } else if (payload.status || payload.consentScopes) {
      /*
       * D11 (arbitrage du 2026-12-02) — un changement de statut ou de
       * consentement ouvre ou ferme l'accès aux données du membre (COOP-05) :
       * il est tracé, avec l'état avant/après, dans la même transaction.
       */
      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'cooperative.member.update',
        resource: 'cooperative_members',
        resourceId: memberId,
        req,
        oldValue: { status: member.status, consentScopes: member.consentScopes },
        newValue: { status: updated.status, consentScopes: updated.consentScopes },
      });
    }

    return updated;
  });
};

/**
 * COOP-03 — import CSV/Excel avec rapport d'erreurs LIGNE PAR LIGNE
 * et détection de doublons. Aucune écriture partielle silencieuse :
 * `dryRun` permet de prévisualiser.
 */
export const importMembers = async (cooperativeId, { csv, dryRun }, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length);
  if (lines.length < 2) throw ApiError.badRequest('Le fichier doit contenir un en-tête et au moins une ligne');

  const headers = lines[0].split(/[,;]/).map((h) => h.trim().toLowerCase());
  const required = ['email'];
  const hasIdentifier = headers.includes('email') || headers.includes('phone');
  if (!hasIdentifier) {
    throw ApiError.badRequest('Colonne « email » ou « phone » requise dans l\'en-tête');
  }

  /*
   * Audit M3 (2026-12-02) — import TOUT-OU-RIEN : hors essai à blanc, lectures,
   * créations et audit sont dans une seule transaction. Avant, une erreur à la
   * ligne N laissait les N-1 premières invitations créées sans trace d'audit.
   */
  const executer = (fn) => (dryRun
    ? fn(prisma)
    : prisma.$transaction(fn, { maxWait: 10_000, timeout: 60_000 }));

  return executer(async (db) => {
    const results = [];
    const seen = new Set();
    let createdCount = 0;

    for (let i = 1; i < lines.length; i += 1) {
      const values = lines[i].split(/[,;]/).map((v) => v.trim());
      const row = Object.fromEntries(headers.map((h, idx) => [h, values[idx] ?? '']));
      const line = i + 1;

      const identifier = (row.email || row.phone || '').toLowerCase();
      if (!identifier) {
        results.push({ line, status: 'error', message: 'Email ou téléphone manquant' });
        continue;
      }

      if (seen.has(identifier)) {
        results.push({ line, status: 'duplicate', message: 'Doublon dans le fichier', identifier });
        continue;
      }
      seen.add(identifier);

      // eslint-disable-next-line no-await-in-loop
      const profile = await db.profile.findFirst({
        where: {
          ...(headers.includes('email') ? { email: identifier } : { phone: identifier }),
          deletedAt: null,
        },
        select: { id: true },
      });

      if (!profile) {
        results.push({
          line,
          status: 'error',
          message: 'Aucun compte AGRIKONNECT pour cet identifiant',
          identifier,
        });
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      const existing = await db.cooperativeMember.findUnique({
        where: { cooperativeId_memberUserId: { cooperativeId, memberUserId: profile.id } },
      });

      if (existing) {
        results.push({ line, status: 'duplicate', message: 'Déjà membre de la coopérative', identifier });
        continue;
      }

      const scopes = (row.consentscopes || 'profile')
        .split('|')
        .map((s) => s.trim())
        .filter((s) => ['profile', 'plots', 'productions', 'soil'].includes(s));

      if (!dryRun) {
        // eslint-disable-next-line no-await-in-loop
        await db.cooperativeMember.create({
          data: {
            cooperativeId,
            memberUserId: profile.id,
            status: 'INVITED',
            consentScopes: scopes.length ? scopes : ['profile'],
            invitedBy: req.user.id,
            consentRecordedAt: new Date(),
          },
        });
      }

      createdCount += 1;
      results.push({ line, status: 'ok', identifier });
    }

    const summary = {
      totalLines: lines.length - 1,
      created: createdCount,
      duplicates: results.filter((r) => r.status === 'duplicate').length,
      errors: results.filter((r) => r.status === 'error').length,
      dryRun,
    };

    if (!dryRun) {
      await audit({
        db,
        actorId: req.user.id,
        action: 'cooperative.members.import',
        resource: 'cooperative_members',
        resourceId: cooperativeId,
        req,
        newValue: summary,
      });
    }

    return { summary, results };
  });
};

/**
 * COOP-04 — vue consolidée : nombre de membres, superficie, cultures,
 * production agrégée des membres AYANT AUTORISÉ les portées correspondantes.
 */
/**
 * Adhésions ACTIVES des membres à leur organisation INDIVIDUELLE (non supprimée).
 * Deux requêtes simples plutôt qu'un filtre relationnel : même résultat, et
 * vérifiable aussi bien sur PostgreSQL que sur le Prisma simulé des tests.
 */
export const adhesionsIndividuelles = async (userIds) => {
  if (!userIds.length) return [];
  const memberships = await prisma.membership.findMany({
    where: { userId: { in: userIds }, status: 'ACTIVE' },
    select: { userId: true, organizationId: true },
  });
  if (!memberships.length) return [];
  const individuelles = await prisma.organization.findMany({
    where: { id: { in: [...new Set(memberships.map((m) => m.organizationId))] }, type: 'INDIVIDUAL', deletedAt: null },
    select: { id: true },
  });
  const ids = new Set(individuelles.map((o) => o.id));
  return memberships.filter((m) => ids.has(m.organizationId));
};

export const overview = async (cooperativeId, req) => {
  await assertCooperative(cooperativeId, req.tenant.organizationId);

  const members = await prisma.cooperativeMember.findMany({
    where: { cooperativeId, status: 'ACTIVE' },
    select: { memberUserId: true, consentScopes: true },
  });

  const userIds = members.map((m) => m.memberUserId);

  /*
   * Le consentement d'un membre porte sur SES données de producteur, rangées
   * dans son organisation individuelle (CDC D2). Sans ce filtre, la carte
   * `userId → organisation` retenait une adhésion arbitraire : une entreprise
   * où le membre est salarié, voire la coopérative elle-même, dont les
   * parcelles se retrouvaient agrégées sans aucun consentement.
   */
  const memberships = await adhesionsIndividuelles(userIds);

  const orgByUser = new Map(memberships.map((m) => [m.userId, m.organizationId]));

  const plotsAuthorized = members
    .filter((m) => m.consentScopes.includes('plots'))
    .map((m) => orgByUser.get(m.memberUserId))
    .filter(Boolean);

  const productionsAuthorized = members
    .filter((m) => m.consentScopes.includes('productions'))
    .map((m) => orgByUser.get(m.memberUserId))
    .filter(Boolean);

  const farmOrganizationIds = [...new Set(plotsAuthorized)];
  const [farms, plots, productions, crops] = await Promise.all([
    farmOrganizationIds.length
      ? prisma.farm.count({
          where: { organizationId: { in: farmOrganizationIds }, deletedAt: null },
        })
      : 0,
    plotsAuthorized.length
      ? prisma.plot.findMany({
          where: { organizationId: { in: plotsAuthorized }, deletedAt: null },
          select: { areaHa: true, currentCropId: true },
        })
      : [],
    productionsAuthorized.length
      ? prisma.production.groupBy({
          by: ['cropId'],
          where: { organizationId: { in: productionsAuthorized }, deletedAt: null },
          _sum: { quantityKg: true },
          _count: { _all: true },
        })
      : [],
    prisma.crop.findMany({ select: { id: true, names: true, slug: true } }),
  ]);

  const cropById = new Map(crops.map((c) => [c.id, c]));

  const totalAreaHa = Math.round(plots.reduce((acc, p) => acc + (p.areaHa ?? 0), 0) * 100) / 100;

  return {
    members: {
      total: members.length,
      withPlotsConsent: plotsAuthorized.length,
      withProductionsConsent: productionsAuthorized.length,
    },
    farms: {
      count: farms,
      scope: 'membres ayant autorisé la portée « plots »',
    },
    plots: {
      count: plots.length,
      totalAreaHa,
      // Note explicite : n'inclut que les membres ayant autorisé la portée
      scope: 'membres ayant autorisé la portée « plots »',
    },
    productions: {
      byCrop: productions.map((p) => ({
        cropId: p.cropId,
        crop: cropById.get(p.cropId)?.names?.fr ?? p.cropId,
        records: p._count._all,
        quantityKg: p._sum.quantityKg ?? 0,
      })),
      scope: 'membres ayant autorisé la portée « productions »',
      source: 'declared',
    },
    crops: [...new Set(plots.map((p) => p.currentCropId).filter(Boolean))].map((id) => ({
      id,
      name: cropById.get(id)?.names?.fr ?? id,
    })),
  };
};
