/**
 * Exigences CDC couvertes : PROF-02, PROF-04, PUB-01, PUB-02, PUB-03, PUB-04, PUB-05, PUB-06, MAP-01, MAP-02, MAP-03, MAP-04, TRC-03, SOIL-16.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { lienProfilFerme } from '../../shared/links.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { approximate, isValidCoordinate, parseBbox } from '../../shared/geo.js';
import { notify } from '../../shared/events.js';
import { translateMessage } from '../../shared/i18n/index.js';

/**
 * Projections publiques (CDC A.3 : « jamais le document brut »).
 *
 * Ces fonctions construisent explicitement chaque champ exposé. Aucun spread
 * d'objet Prisma n'est utilisé : on ne peut donc pas divulguer un champ privé
 * par accident (téléphone, email, coordonnées exactes, documents).
 */

const CONTACT_MASK = {
  public: 'public',
  onRequest: 'onRequest',
  private: 'private',
};

const resolveContact = (farm, profile) => {
  const visibility = farm.visibility ?? {};
  const out = {};

  if ((visibility.phone ?? 'private') === 'public' && profile?.phone) out.phone = profile.phone;
  if ((visibility.whatsapp ?? 'private') === 'public' && profile?.whatsapp) out.whatsapp = profile.whatsapp;
  if ((visibility.email ?? 'private') === 'public' && profile?.email) out.email = profile.email;

  return {
    ...out,
    /** Indique qu'un contact existe mais reste masqué : permet le formulaire de contact (PUB-06). */
    masked: Object.keys(out).length === 0,
    requestAvailable: ['public', 'onRequest'].includes(visibility.phone ?? 'private'),
  };
};

const projectPublicOwner = (owner) => {
  if (!owner) return null;
  const professional = owner.professionalProfile ?? {};
  const publicFields = new Set(professional.publicFields ?? []);
  const profile =
    professional.publicProfile === true
      ? {
          ...(publicFields.has('identity')
            ? { jobTitle: professional.jobTitle, activityDomain: professional.activityDomain, expertise: professional.expertise }
            : {}),
          ...(publicFields.has('biography') ? { biography: professional.biography, yearsExperience: professional.yearsExperience } : {}),
          ...(publicFields.has('services') ? { services: professional.services } : {}),
          ...(publicFields.has('certifications') ? { certifications: professional.certifications } : {}),
          ...(publicFields.has('zones') ? { interventionZones: professional.interventionZones } : {}),
          ...(publicFields.has('portfolio') ? { portfolioUrl: professional.portfolioUrl } : {}),
          available: Boolean(professional.available),
        }
      : null;
  return {
    firstName: owner.firstName,
    lastName: owner.lastName,
    avatarUrl: owner.avatarUrl,
    professionalProfile: profile,
  };
};

/*
 * Fiche publique enrichie (décision du 2026-12-02 : « parcelles + lots,
 * minimal »). Liste blanche stricte, construite champ par champ :
 * - parcelle : code traçable, superficie, culture en cours, statut —
 *   JAMAIS la géométrie, les coordonnées, le nom libre ni la description ;
 * - lot : code traçable, culture, MOIS de récolte, campagne, code parcelle —
 *   JAMAIS la quantité, la qualité, les pertes, la destination ni les observations ;
 * - organisation de rattachement : nom, type et lien, seulement pour une
 *   coopérative ou une entreprise dont le profil public est activé.
 */
const PUBLIC_PLOTS_MAX = 50;
const PUBLIC_LOTS_MAX = 5;
const PUBLIC_PLOT_SELECT = {
  code: true,
  areaHa: true,
  status: true,
  currentCrop: { select: { slug: true, names: true } },
};
const PUBLIC_LOT_SELECT = {
  lotCode: true,
  harvestedAt: true,
  season: true,
  crop: { select: { slug: true, names: true } },
  plot: { select: { code: true } },
};
const projectCrop = (crop) => (crop ? { slug: crop.slug, name: crop.names?.fr ?? crop.slug } : null);
const projectPublicPlot = (plot) => ({
  code: plot.code,
  areaHa: plot.areaHa ?? null,
  status: plot.status ?? null,
  crop: projectCrop(plot.currentCrop),
});
const projectPublicLot = (lot) => ({
  code: lot.lotCode,
  crop: projectCrop(lot.crop),
  harvestedMonth: lot.harvestedAt ? new Date(lot.harvestedAt).toISOString().slice(0, 7) : null,
  season: lot.season ?? null,
  plotCode: lot.plot?.code ?? null,
});
const projectAffiliation = (organization) => {
  if (!organization || !['COOPERATIVE', 'COMPANY'].includes(organization.type)) return null;
  if (organization.settings?.publicProfile !== true) return null;
  return { name: organization.name, type: organization.type, slug: organization.slug ?? null };
};

const projectFarm = (farm, { owner, plotsCount = 0, crops = [], media = [], plots = [], productions = [], organization = null }) => ({
  slug: farm.slug,
  name: farm.name,
  farmType: farm.farmType ?? null,
  description: farm.description,
  countryCode: farm.countryCode,
  adminPath: {
    province: farm.province,
    territory: farm.territory,
    sector: farm.sector,
    village: farm.village,
  },
  // Position publique : approximative par défaut (MAP-04, SEC-12)
  location:
    farm.publicLatitude !== null && farm.publicLongitude !== null
      ? {
          type: 'Point',
          coordinates: [farm.publicLongitude, farm.publicLatitude],
          precision: farm.publicLocationPrecision,
        }
      : null,
  totalAreaHa: farm.totalAreaHa,
  workers: farm.workers,
  capacity: farm.capacity,
  foundedYear: farm.foundedYear,
  crops: crops.map((c) => ({ slug: c.crop.slug, name: c.crop.names?.fr ?? c.crop.slug })),
  gallery: media.map((m) => ({ url: m.url, caption: m.caption, kind: m.kind })),
  plotsCount,
  plots: plots.map(projectPublicPlot),
  recentLots: productions.map(projectPublicLot),
  organization: projectAffiliation(organization),
  contact: resolveContact(farm, owner),
  /**
   * VER-04 : provenance affichée séparément.
   * « déclaré par le producteur » ≠ « vérifié par AGRIKONNECT ».
   */
  verification: {
    status: farm.verificationStatus ?? 'UNVERIFIED',
    verifiedAt: farm.verifiedAt,
    label: farm.verificationStatus
      ? 'Vérifié par AGRIKONNECT'
      : 'Déclaré par le producteur',
  },
  owner: projectPublicOwner(owner),
  /**
   * PUB-05 — un profil non vérifié n'est pas indexable.
   * La directive est produite côté serveur : elle ne dépend pas du rendu client.
   */
  seo: {
    indexable: Boolean(farm.verifiedAt),
    robots: farm.verifiedAt ? 'index,follow' : 'noindex,follow',
    canonicalUrl: lienProfilFerme(farm.slug),
  },
  viewCount: farm.viewCount,
  source: farm.source,
  updatedAt: farm.updatedAt,
});

/** PUB-01 — page publique d'une exploitation. */
export const getFarmBySlug = async (slug, req) => {
  const farm = await prisma.farm.findFirst({
    where: {
      OR: [{ slug }, { previousSlugs: { has: slug } }],
      deletedAt: null,
      isPublic: true,
    },
    include: {
      crops: { include: { crop: { select: { slug: true, names: true } } } },
      media: { where: { deletedAt: null }, orderBy: { position: 'asc' }, take: 24 },
      organization: { include: { memberships: { where: { status: 'ACTIVE' }, take: 1 } } },
      _count: { select: { plots: { where: { deletedAt: null } } } },
      plots: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' }, take: PUBLIC_PLOTS_MAX, select: PUBLIC_PLOT_SELECT },
      productions: { where: { deletedAt: null }, orderBy: { harvestedAt: 'desc' }, take: PUBLIC_LOTS_MAX, select: PUBLIC_LOT_SELECT },
    },
  });

  if (!farm) throw ApiError.notFound('Profil introuvable ou non publié');

  // Compteur de vues agrégé, sans donnée personnelle du visiteur (PROF-04)
  await prisma.farm.update({ where: { id: farm.id }, data: { viewCount: { increment: 1 } } });

  const ownerId = farm.organization.memberships[0]?.userId;
  const owner = ownerId
    ? await prisma.profile.findUnique({
        where: { id: ownerId },
        select: {
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
          whatsapp: true,
          avatarUrl: true,
          professionalProfile: true,
        },
      })
    : null;

  return {
    slug: farm.slug,
    canonicalSlug: farm.slug,
    redirectedFrom: slug !== farm.slug ? slug : null,
    farm: projectFarm(farm, {
      owner,
      plotsCount: farm._count?.plots ?? 0,
      crops: farm.crops ?? [],
      media: farm.media ?? [],
      plots: farm.plots ?? [],
      productions: farm.productions ?? [],
      organization: farm.organization,
    }),
    share: {
      url: lienProfilFerme(farm.slug),
      // PUB-04 : métadonnées Open Graph prêtes pour le rendu serveur
      openGraph: {
        title: `${farm.name} — AGRIKONNECT AFRICA`,
        description: farm.description?.slice(0, 160) ?? 'Profil agricole professionnel',
        image: farm.media?.[0]?.url ?? null,
        type: 'profile',
      },
    },
  };
};

/** PUB-06 — contact sans révéler les coordonnées. */
export const contactFarm = async (slug, payload) => {
  const farm = await prisma.farm.findFirst({
    where: { slug, deletedAt: null, isPublic: true },
    include: { organization: { include: { memberships: { where: { status: 'ACTIVE' }, take: 1 } } } },
  });

  if (!farm) throw ApiError.notFound('Profil introuvable');

  const ownerId = farm.organization.memberships[0]?.userId;
  const owner = ownerId
    ? await prisma.profile.findUnique({ where: { id: ownerId }, select: { locale: true } })
    : null;

  /*
   * Le message passe par l'API : il est déposé dans les notifications du
   * producteur (page Notifications de son espace), sans aucun envoi d'e-mail.
   * Rédigé dans la langue du destinataire (I18N-01).
   */
  if (ownerId) {
    const L = (message) => translateMessage(message, owner?.locale);
    const nonRenseigne = L('non renseigné');
    await notify({
      userId: ownerId,
      type: 'FARM_CONTACT',
      channels: ['IN_APP'],
      title: 'Nouveau message d’un visiteur',
      body: [
        L('Un visiteur souhaite te contacter via ton profil public.'),
        '',
        `${L('Nom :')} ${payload.name ?? nonRenseigne}`,
        `${L('Email de réponse :')} ${payload.email ?? nonRenseigne}`,
        `${L('Téléphone :')} ${payload.phone ?? nonRenseigne}`,
        '',
        payload.message,
        '',
        L('— Réponds directement à ce visiteur depuis tes coordonnées. AGRIKONNECT n\'a pas transmis les tiennes.'),
      ].join('\n'),
      payload: { farmId: farm.id, farmSlug: farm.slug, farmName: farm.name },
    });
  }

  return { sent: true, message: translateMessage('Message transmis au producteur') };
};

/**
 * MAP-01 → MAP-04 — carte agricole.
 * Chargement par emprise (bbox) + filtres, jamais tout le jeu de données.
 * Positions arrondies : la coordonnée exacte n'est jamais exposée.
 */
export const map = async (query) => {
  const { bbox, countryCode, province, cropId, limit = 200, locale = 'fr' } = query;
  const bounds = bbox ? parseBbox(bbox) : null;

  if (bbox && !bounds) throw ApiError.badRequest('Paramètre bbox invalide (minLng,minLat,maxLng,maxLat)');

  const farms = await prisma.farm.findMany({
    where: {
      deletedAt: null,
      isPublic: true,
      publicLatitude: { not: null },
      publicLongitude: { not: null },
      ...(bounds
        ? {
            publicLongitude: { gte: bounds.minLng, lte: bounds.maxLng },
            publicLatitude: { gte: bounds.minLat, lte: bounds.maxLat },
          }
        : {}),
      ...(countryCode ? { countryCode } : {}),
      ...(province ? { province } : {}),
      ...(cropId ? { crops: { some: { cropId } } } : {}),
    },
    take: Math.min(Number(limit), 500),
    select: {
      slug: true,
      name: true,
      countryCode: true,
      province: true,
      publicLatitude: true,
      publicLongitude: true,
      totalAreaHa: true,
      verificationStatus: true,
      crops: { select: { crop: { select: { slug: true, names: true } } } },
    },
  });

  return {
    type: 'FeatureCollection',
    features: farms.map((farm) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        // Double arrondi de sécurité : même si la donnée stockée bougeait,
        // la sortie publique reste approximative.
        coordinates: [
          approximate(farm.publicLongitude, env.PUBLIC_COORD_DECIMALS),
          approximate(farm.publicLatitude, env.PUBLIC_COORD_DECIMALS),
        ],
      },
      properties: {
        slug: farm.slug,
        name: farm.name,
        countryCode: farm.countryCode,
        province: farm.province,
        totalAreaHa: farm.totalAreaHa,
        crops: farm.crops.map((c) => c.crop.names?.[locale] ?? c.crop.names?.fr ?? c.crop.slug),
        verified: Boolean(farm.verificationStatus),
        precision: 'approximate',
      },
    })),
    meta: {
      count: farms.length,
      bbox: bounds,
      // MAP-03 : le regroupement (clusters) est fait côté client à partir de ce jeu
      clustering: 'client',
      note: 'Les positions affichées sont approximatives. Les coordonnées exactes ne sont jamais publiées.',
    },
  };
};

/**
 * Carte d'annuaire (`GET /public/farms`) — projection explicite, champ par champ.
 *
 * Identité affichée de l'exploitant (`owner`) :
 * - exploitation d'un producteur individuel → prénom + nom et avatar du
 *   responsable, comme sur la fiche publique (PUB-01) ;
 * - exploitation d'une coopérative / entreprise → nom de l'organisation, et
 *   son logo seulement si son profil public est activé.
 * JAMAIS de téléphone, d'e-mail, de WhatsApp ni d'identifiant interne.
 */
const ROLE_PUBLIC = { INDIVIDUAL: 'PRODUCER', COOPERATIVE: 'COOPERATIVE', COMPANY: 'COMPANY' };
const projectFarmListItem = (farm) => {
  const organization = farm.organization ?? null;
  const responsable = organization?.memberships?.[0]?.user ?? null;
  const individuel = !organization || organization.type === 'INDIVIDUAL';
  const nomResponsable = [responsable?.firstName, responsable?.lastName].filter(Boolean).join(' ').trim();
  const profilPublic = organization?.settings?.publicProfile === true;
  return {
    slug: farm.slug,
    name: farm.name,
    farmType: farm.farmType ?? null,
    countryCode: farm.countryCode,
    province: farm.province ?? null,
    territory: farm.territory ?? null,
    description: farm.description ?? null,
    totalAreaHa: farm.totalAreaHa ?? null,
    verificationStatus: farm.verificationStatus ?? null,
    verified: Boolean(farm.verifiedAt) || Boolean(farm.verificationStatus),
    updatedAt: farm.updatedAt,
    crops: farm.crops ?? [],
    imageUrl: farm.media?.[0]?.url ?? null,
    owner: {
      displayName: individuel ? nomResponsable || organization?.name || null : organization.name,
      avatarUrl: individuel ? responsable?.avatarUrl ?? null : profilPublic ? organization.profileDetails?.logoUrl ?? null : null,
      role: ROLE_PUBLIC[organization?.type] ?? 'PRODUCER',
    },
  };
};

/** Annuaire public (SEO : /farmers, /cooperatives). */
export const listPublicFarms = async (query) => {
  const { page = 1, limit = 20, countryCode, province, cropId, search } = query;

  const where = {
    deletedAt: null,
    isPublic: true,
    ...(countryCode ? { countryCode } : {}),
    ...(province ? { province } : {}),
    ...(cropId ? { crops: { some: { cropId } } } : {}),
    ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.farm.findMany({
      where,
      skip: (Number(page) - 1) * Number(limit),
      take: Math.min(Number(limit), 100),
      orderBy: { updatedAt: 'desc' },
      select: {
        slug: true,
        name: true,
        farmType: true,
        countryCode: true,
        province: true,
        territory: true,
        description: true,
        totalAreaHa: true,
        verificationStatus: true,
        verifiedAt: true,
        updatedAt: true,
        crops: { select: { crop: { select: { slug: true, names: true } } } },
        media: { where: { deletedAt: null }, orderBy: { position: 'asc' }, take: 1, select: { url: true } },
        organization: {
          select: {
            type: true,
            name: true,
            settings: true,
            profileDetails: true,
            // Responsable : même règle que la fiche (PUB-01) — nom et avatar seulement.
            memberships: {
              where: { status: 'ACTIVE' },
              orderBy: { joinedAt: 'asc' },
              take: 1,
              select: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
            },
          },
        },
      },
    }),
    prisma.farm.count({ where }),
  ]);

  return { items: items.map(projectFarmListItem), total, page: Number(page), limit: Number(limit) };
};

/** Profil institutionnel public, filtré champ par champ selon les réglages de l'organisation. */
export const getOrganizationBySlug = async (slug) => {
  const organization = await prisma.organization.findFirst({
    where: { slug, deletedAt: null },
    select: {
      type: true,
      name: true,
      slug: true,
      description: true,
      countryCode: true,
      createdAt: true,
      profileDetails: true,
      settings: true,
    },
  });
  const settings = organization?.settings ?? {};
  if (!organization || settings.publicProfile !== true) {
    throw ApiError.notFound('Profil d’organisation introuvable ou non publié');
  }

  const details = organization.profileDetails ?? {};
  const fields = new Set(settings.publicFields ?? []);
  const publicDetails = {
    officialName: details.officialName ?? null,
    tradingName: details.tradingName ?? null,
    logoUrl: details.logoUrl ?? null,
    coverUrl: details.coverUrl ?? null,
    sector: details.sector ?? null,
    foundedAt: details.foundedAt ?? null,
  };
  if (fields.has('description')) publicDetails.description = organization.description;
  if (fields.has('activities')) publicDetails.activities = details.activities ?? [];
  if (fields.has('locations')) publicDetails.locations = details.locations ?? [];
  if (fields.has('partners')) publicDetails.partners = details.partners ?? [];
  if (fields.has('contact')) {
    publicDetails.officialPhone = details.officialPhone ?? null;
    publicDetails.institutionalEmail = details.institutionalEmail ?? null;
    publicDetails.website = details.website ?? null;
    publicDetails.socialLinks = details.socialLinks ?? [];
  }

  return {
    name: organization.name,
    type: organization.type,
    slug: organization.slug,
    countryCode: organization.countryCode,
    createdAt: organization.createdAt,
    profile: publicDetails,
  };
};

/* ─────────────────────────── PUB-03 : QR du profil public ─────────────────────────── */

/**
 * QR code du profil public.
 *
 * Le QR ne contient QUE l'URL publique canonique : aucun identifiant technique,
 * aucune donnée personnelle. Le rendu PNG/SVG est produit côté serveur, ce qui
 * évite toute dépendance à un service tiers (et toute fuite d'URL de visite).
 */
export const farmQr = async (slug, { format = 'png', size = 512 } = {}) => {
  const farm = await prisma.farm.findFirst({
    where: { slug, deletedAt: null, isPublic: true },
    select: { slug: true, name: true },
  });
  if (!farm) throw ApiError.notFound('Profil introuvable ou non publié');

  const { default: QRCode } = await import('qrcode');
  const url = lienProfilFerme(farm.slug);
  const options = format === 'svg' ? { type: 'svg', margin: 1 } : { type: 'png', margin: 1, width: Number(size) };

  const buffer =
    format === 'svg'
      ? Buffer.from(await QRCode.toString(url, { ...options, errorCorrectionLevel: 'M' }), 'utf8')
      : await QRCode.toBuffer(url, { ...options, errorCorrectionLevel: 'M' });

  return {
    buffer,
    contentType: format === 'svg' ? 'image/svg+xml' : 'image/png',
    filename: `qr-${farm.slug}.${format}`,
    payload: { url, encodes: 'URL publique uniquement', name: farm.name },
  };
};

/* ─────────────────────────── TRC-03 : page publique de lot ─────────────────────────── */

/* ─────────────────────────── SOIL-16 : statistiques de sol agrégées (S5) ─────────────────────────── */

const K_ANONYMITY = Number(process.env.AGGREGATE_MIN_GROUP_SIZE ?? 10);

/**
 * Statistiques de sol agrégées au niveau pays/zone.
 *
 * S5 exige un k-anonymat ≥ 10 : en dessous du seuil, la ligne est SUPPRIMÉE
 * (jamais arrondie, jamais complétée). Les valeurs sont des moyennes de
 * paramètres mesurés, sans aucune référence à une parcelle identifiable.
 */
export const soilStats = async ({ countryCode, parameter } = {}) => {
  const assessments = await prisma.soilAssessment.findMany({
    where: { deletedAt: null, ...(countryCode ? { countryCode } : {}) },
    include: { parameters: true },
  });

  const groups = new Map();
  for (const assessment of assessments) {
    const key = assessment.countryCode;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(assessment);
  }

  const rows = [];
  const suppressed = [];

  for (const [country, list] of groups.entries()) {
    if (list.length < K_ANONYMITY) {
      suppressed.push({ countryCode: country, assessments: list.length, reason: `k < ${K_ANONYMITY}` });
      continue;
    }

    const values = new Map();
    for (const assessment of list) {
      for (const p of assessment.parameters) {
        if (p.numericValue === null || p.numericValue === undefined) continue;
        if (parameter && p.key !== parameter) continue;
        if (!values.has(p.key)) values.set(p.key, []);
        values.get(p.key).push(p.numericValue);
      }
    }

    const means = [...values.entries()].map(([key, series]) => ({
      parameter: key,
      mean: Math.round((series.reduce((a, b) => a + b, 0) / series.length) * 1000) / 1000,
      samples: series.length,
      // Un paramètre trop peu renseigné n'est pas publié non plus.
      published: series.length >= K_ANONYMITY,
    }));

    rows.push({
      countryCode: country,
      assessments: list.length,
      parameters: means.filter((m) => m.published),
      withheldParameters: means.filter((m) => !m.published).map((m) => m.parameter),
    });
  }

  return {
    kAnonymity: K_ANONYMITY,
    rows,
    suppressedGroups: suppressed,
    provenance: {
      method: 'moyenne de paramètres mesurés, groupée par pays',
      individuals: 'aucune parcelle, aucune exploitation identifiable',
      rule: `tout groupe de moins de ${K_ANONYMITY} analyses est supprimé (S5 / SOIL-16)`,
    },
  };
};
