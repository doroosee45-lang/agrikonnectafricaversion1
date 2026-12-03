import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { resolveId } from '../../shared/ids.js';
import { uniqueSlug } from '../../shared/slug.js';
import { audit } from '../../shared/audit.js';

const shape = (organization, roles = []) => ({
  id: organization.id,
  type: organization.type,
  name: organization.name,
  slug: organization.slug,
  description: organization.description,
  profileDetails: organization.profileDetails ?? null,
  settings: organization.settings ?? null,
  countryCode: organization.countryCode,
  province: organization.province ?? null,
  currency: organization.currency ?? null,
  city: organization.profileDetails?.city ?? null,
  address: organization.profileDetails?.address ?? null,
  phone: organization.profileDetails?.phone ?? null,
  email: organization.profileDetails?.email ?? null,
  logoUrl: organization.profileDetails?.logoUrl ?? null,
  documents: organization.profileDetails?.documents ?? [],
  roles,
  createdAt: organization.createdAt,
  cooperative: organization.cooperative ?? null,
});

export const listMine = async (req) => {
  const memberships = await prisma.membership.findMany({
    where: { userId: req.user.id, status: 'ACTIVE', organization: { deletedAt: null } },
    include: { organization: { include: { cooperative: true } } },
    orderBy: { joinedAt: 'asc' },
  });

  return memberships.map((m) => shape(m.organization, m.roles));
};

export const getOne = async (id, req) => {
  const membership = req.user.memberships.find((m) => m.organizationId === id);
  if (!membership) throw ApiError.notFound('Organisation introuvable');

  const organization = await prisma.organization.findFirst({
    where: { id, deletedAt: null },
    include: { cooperative: true },
  });

  if (!organization) throw ApiError.notFound('Organisation introuvable');
  return shape(organization, membership.roles);
};

export const create = async (payload, req) => {
  const organizationType = payload.type === 'AGRICULTURAL_COMPANY' ? 'COMPANY' : payload.type;
  const slug = await uniqueSlug(payload.name, async (candidate) =>
    Boolean(await prisma.organization.findFirst({ where: { slug: candidate } })),
  );

  const result = await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: {
        id: resolveId(),
        type: organizationType,
        name: payload.name,
        slug,
        description: payload.description ?? null,
        profileDetails: {
          city: payload.city,
          ...(payload.address !== undefined ? { address: payload.address } : {}),
          ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
          ...(payload.email !== undefined ? { email: payload.email } : {}),
          ...(payload.logoUrl !== undefined ? { logoUrl: payload.logoUrl } : {}),
          ...(payload.documents !== undefined ? { documents: payload.documents } : {}),
        },
        countryCode: payload.countryCode,
        // V10 — isolation territoriale du tenant ; V5/V7 — devise par défaut.
        province: payload.province ?? null,
        currency: payload.currency ?? null,
        createdBy: req.user.id,
      },
    });

    const membership = await tx.membership.create({
      data: {
        userId: req.user.id,
        organizationId: organization.id,
        roles: [organizationType === 'COOPERATIVE' ? 'COOPERATIVE_ADMIN' : 'AGRICULTURAL_COMPANY'],
        status: 'ACTIVE',
        createdBy: req.user.id,
      },
    });

    let cooperative = null;
    if (organizationType === 'COOPERATIVE') {
      cooperative = await tx.cooperative.create({
        data: {
          id: resolveId(),
          organizationId: organization.id,
          legalStatus: payload.legalStatus ?? null,
          foundedYear: payload.foundedYear ?? null,
          description: payload.description ?? null,
          province: payload.province ?? null,
          territory: payload.territory ?? null,
        },
      });
    }

    await audit({
      actorId: req.user.id,
      action: 'organization.create',
      resource: 'organizations',
      resourceId: organization.id,
      req,
      newValue: { type: organizationType, name: payload.name },
      db: tx,
    });

    return { organization, membership, cooperative };
  });

  return {
    ...shape({ ...result.organization, cooperative: result.cooperative }, result.membership.roles),
  };
};

export const update = async (id, payload, req) => {
  const organization = await prisma.organization.findFirst({ where: { id, deletedAt: null } });
  /*
   * Seule l'organisation ACTIVE est modifiable (les rôles vérifiés par
   * `authorize('organizations.write')` sont ceux de ce tenant).
   *
   * `assertOwnership` compare `resource.organizationId` : une organisation n'a
   * pas ce champ (son identifiant est `id`), la comparaison échouait toujours
   * et la route répondait 404 à tout le monde, responsable compris.
   */
  if (!organization || organization.id !== req.tenant.organizationId) {
    throw ApiError.notFound('Organisation introuvable');
  }

  const { legalStatus, foundedYear, province, territory, city, address, phone, email, logoUrl, documents, profileDetails, ...orgFields } = payload;
  const currentProfileDetails = organization.profileDetails ?? {};
  const nextProfileDetails = {
    ...currentProfileDetails,
    ...(profileDetails ?? {}),
    ...(city !== undefined ? { city } : {}),
    ...(address !== undefined ? { address } : {}),
    ...(phone !== undefined ? { phone } : {}),
    ...(email !== undefined ? { email } : {}),
    ...(logoUrl !== undefined ? { logoUrl } : {}),
    ...(documents !== undefined ? { documents } : {}),
  };

  const updated = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.update({
      where: { id },
      // La province est aussi portée par le tenant (V10), pas seulement par la coopérative.
      data: {
        ...orgFields,
        ...(province !== undefined ? { province } : {}),
        ...(Object.keys(nextProfileDetails).length ? { profileDetails: nextProfileDetails } : {}),
        version: { increment: 1 },
      },
    });

    const cooperative =
      org.type === 'COOPERATIVE'
        ? await tx.cooperative.update({
            where: { organizationId: id },
            data: {
              ...(legalStatus !== undefined ? { legalStatus } : {}),
              ...(foundedYear !== undefined ? { foundedYear } : {}),
              ...(province !== undefined ? { province } : {}),
              ...(territory !== undefined ? { territory } : {}),
            },
          })
        : null;

    await audit({
      actorId: req.user.id,
      action: 'organization.update',
      resource: 'organizations',
      resourceId: id,
      req,
      oldValue: {
        name: organization.name,
        countryCode: organization.countryCode,
        province: organization.province,
        currency: organization.currency,
      },
      newValue: payload,
      db: tx,
    });

    return { org, cooperative };
  });

  return shape({ ...updated.org, cooperative: updated.cooperative }, req.tenant.roles);
};
