/**
 * Types miroirs du contrat backend (CDC §13.1 / A.5).
 *
 * Les formes ci-dessous sont recopiées des projections réelles de
 * `backend/src/modules/*` : `public.service.js` (projectFarm, map, soilStats),
 * `auth.service.js` (publicUser, session), `prices.service.js`,
 * `weather.service.js`, `traceability.service.js` (publicView).
 * Aucune projection n'est inventée côté client : si un champ n'existe pas côté
 * serveur, il n'existe pas ici.
 */

// ─── Enveloppe ────────────────────────────────────────────────

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  nextCursor?: string | null;
  hasMore?: boolean;
  /** Messages de contact non traités (GET /admin/contact-messages). */
  unread?: number;
}

export interface TenantDashboard extends Record<string, unknown> {
  tiles: Record<string, { value: number; source: string }>;
}

/**
 * Audit M-H1 — réponse EXACTE de `POST /cooperatives/:id/members/import`
 * (backend/src/modules/cooperatives/cooperatives.service.js `importMembers`).
 * Aucun identifiant n'est renvoyé ligne par ligne (audit H-01).
 */
export interface ImportMembresResume {
  totalLines: number;
  accepted: number;
  created: number;
  duplicates: number;
  errors: number;
  dryRun: boolean;
}

export interface ImportMembresLigne {
  line: number;
  status: 'error' | 'duplicate';
  reason?: string;
}

export interface ImportMembresResultat {
  summary: ImportMembresResume;
  results: ImportMembresLigne[];
  message?: string;
}

export interface ApiEnvelope<T> {
  success: true;
  message?: string;
  data: T;
  meta?: ApiMeta;
}

export interface ApiFieldError {
  field: string;
  code?: string;
  message?: string;
}

export interface ApiErrorBody {
  success: false;
  message: string;
  requestId?: string | null;
  errors?: ApiFieldError[];
  details?: Record<string, unknown>;
  stack?: string;
}

/** Erreur normalisée côté client : un seul type à intercepter dans l'UI. */
export class RequestError extends Error {
  readonly status: number;
  readonly fields: ApiFieldError[];
  readonly details: Record<string, unknown>;
  readonly requestId?: string | null;
  /** true quand le serveur réclame le second facteur (NFR-01). */
  readonly mfaRequired: boolean;

  constructor(status: number, message: string, body?: Partial<ApiErrorBody>) {
    super(message);
    this.name = 'RequestError';
    this.status = status;
    this.fields = body?.errors ?? [];
    this.details = body?.details ?? {};
    this.requestId = body?.requestId ?? null;
    this.mfaRequired = Boolean(this.details.mfaRequired);
  }

  get kind(): ErrorKind {
    if (this.status === 0) return 'network';
    if (this.status === 401) return 'unauthorized';
    if (this.status === 403) return 'forbidden';
    if (this.status === 404) return 'notFound';
    if (this.status === 409) return 'conflict';
    if (this.status === 422) return 'validation';
    if (this.status === 429) return 'rateLimit';
    if (this.status >= 500) return 'server';
    return 'unknown';
  }
}

export type ErrorKind =
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'validation'
  | 'rateLimit'
  | 'server'
  | 'unknown';

/** Clé i18n associée à chaque famille d'erreur (`errors.*`). */
export const ERROR_KIND_I18N: Record<ErrorKind, string> = {
  network: 'errors.network',
  unauthorized: 'errors.unauthorized',
  forbidden: 'errors.forbidden',
  notFound: 'errors.notFound',
  conflict: 'errors.conflict',
  validation: 'errors.validation',
  rateLimit: 'errors.rateLimit',
  server: 'errors.server',
  unknown: 'errors.unknown',
};

// ─── Auth ─────────────────────────────────────────────────────

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Secondes. */
  expiresIn: number;
  tokenType?: string;
  /** Audit C-03 — preuve de second facteur liée à la session, renvoyée en `X-MFA-Proof`. */
  mfaProof?: string;
}

export interface OrganizationRef {
  id: string;
  type: string;
  name: string;
  slug?: string;
  roles?: string[];
}

export interface ProfessionalProfile {
  jobTitle?: string;
  activityDomain?: string;
  expertise?: string;
  specialties?: string[];
  yearsExperience?: number;
  biography?: string;
  services?: string[];
  interventionZones?: string[];
  certifications?: string[];
  portfolioUrl?: string;
  available?: boolean;
  publicProfile?: boolean;
  publicFields?: string[];
}

export interface AccountPreferences {
  address?: string;
  language?: 'fr' | 'en';
  theme?: 'system' | 'light' | 'dark';
  compactNavigation?: boolean;
  communicationEmail?: boolean;
  communicationSms?: boolean;
}

/** `publicUser()` — projection AUTH renvoyée par login/register/me. */
export interface PublicUser {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  whatsapp: string | null;
  locale: string;
  countryCode: string;
  status: string;
  avatarUrl: string | null;
  professionalProfile: ProfessionalProfile | null;
  accountPreferences: AccountPreferences | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  organizations: OrganizationRef[];
}

export interface LoginResult {
  user: PublicUser;
  session: Session;
}

/** PROF-01 — `GET /me` : profil + complétude + compteurs du tenant actif. */
export interface MeResult {
  user: PublicUser;
  completeness: {
    percent: number;
    done: number;
    total: number;
    criteria: Array<{ key: string; label: string; done: boolean }>;
    missing: string[];
  };
  counts: { farms: number; plots: number; productions: number };
  activeOrganizationId: string | null;
}

/** `GET /me/permissions` — rôles effectifs et permissions accordées. */
export interface PermissionsResult {
  roles: string[];
  permissions: string[];
}

export interface RegisterResult {
  user: PublicUser;
  organization: { id: string; type: string; name: string };
  /** null quand l'inscription s'est faite par téléphone (pas de session immédiate). */
  session: Session | null;
  nextSteps: string[];
}

/** AUTH-01 — types de compte ouvrables en libre-service (jamais ADMIN/VERIFIER). */
export type SelfServiceAccountType =
  | 'FARMER'
  | 'COOPERATIVE_ADMIN'
  | 'AGRICULTURAL_COMPANY'
  | 'AGRONOMIST';

export interface RegisterPayload {
  accountType: SelfServiceAccountType;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: true;
  province: string;
  city: string;
  locale?: 'fr' | 'en';
  countryCode: string;
  whatsapp?: string;
  cooperativeName?: string;
  consentReference?: string;
}

export interface LoginPayload {
  identifier: string;
  password: string;
  /** Second facteur (TOTP ou code de secours) dès que la MFA est active. */
  mfaCode?: string;
}

// ─── Public (aucune authentification) ─────────────────────────

export interface PublicFarmListItem {
  slug: string;
  name: string;
  countryCode: string;
  province: string | null;
  description: string | null;
  totalAreaHa: number | null;
  verificationStatus: string | null;
  updatedAt: string;
  crops: Array<{ crop: { slug: string; names: Record<string, string> | null } }>;
  farmType?: string | null;
  territory?: string | null;
  /** Vérifiée par AgriKonnect (verifiedAt ou niveau de vérification). */
  verified?: boolean;
  /** Photo principale publiée de l'exploitation, sinon null. */
  imageUrl?: string | null;
  /** Identité publique de l'exploitant : jamais de téléphone ni d'e-mail. */
  owner?: { displayName: string | null; avatarUrl: string | null; role: 'PRODUCER' | 'COOPERATIVE' | 'COMPANY' };
}

export interface PublicFarmListResult {
  items: PublicFarmListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface PublicContact {
  phone?: string;
  whatsapp?: string;
  email?: string;
  /** true = le contact existe mais reste masqué → formulaire PUB-06. */
  masked: boolean;
  requestAvailable: boolean;
}

export interface PublicFarm {
  slug: string;
  name: string;
  description: string | null;
  countryCode: string;
  adminPath: {
    province: string | null;
    territory: string | null;
    sector: string | null;
    village: string | null;
  };
  /** Position volontairement approximative (MAP-04 / SEC-12). */
  location: { type: 'Point'; coordinates: [number, number]; precision: string } | null;
  totalAreaHa: number | null;
  workers: number | null;
  capacity: string | null;
  foundedYear: number | null;
  crops: Array<{ slug: string; name: string }>;
  gallery: Array<{ url: string; caption: string | null; kind: string }>;
  plotsCount: number;
  /** Type d'exploitation (FAMILIALE, SEMI_INDUSTRIELLE, AGRO_INDUSTRIELLE, EXPERIMENTALE). */
  farmType?: string | null;
  /** Parcelles : code traçable, superficie, culture, statut (jamais la géométrie). */
  plots?: Array<{ code: string; areaHa: number | null; status: string | null; crop: { slug: string; name: string } | null }>;
  /** 5 dernières récoltes : code LOT, culture, mois, campagne (jamais la quantité). */
  recentLots?: Array<{ code: string; crop: { slug: string; name: string } | null; harvestedMonth: string | null; season: string | null; plotCode: string | null }>;
  /** Coopérative / entreprise de rattachement, seulement si son profil est public. */
  organization?: { name: string; type: string; slug: string | null } | null;
  contact: PublicContact;
  /** VER-04 — « vérifié par AGRIKONNECT » ≠ « déclaré par le producteur ». */
  verification: { status: string; verifiedAt: string | null; label: string };
  owner: {
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    professionalProfile: ProfessionalProfile | null;
  } | null;
  seo: { indexable: boolean; robots: string; canonicalUrl: string };
  viewCount: number;
  source: string;
  updatedAt: string;
}

export interface PublicFarmPage {
  slug: string;
  canonicalSlug: string;
  redirectedFrom: string | null;
  farm: PublicFarm;
  share: {
    url: string;
    openGraph: { title: string; description: string; image: string | null; type: string };
  };
}

export interface MapFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    slug: string;
    name: string;
    countryCode: string;
    province: string | null;
    totalAreaHa: number | null;
    crops: string[];
    verified: boolean;
    precision: 'approximate';
  };
}

export interface MapResult {
  type: 'FeatureCollection';
  features: MapFeature[];
  meta: {
    count: number;
    bbox: { minLng: number; minLat: number; maxLng: number; maxLat: number } | null;
    clustering: 'client';
    note: string;
  };
}

export interface SoilStatsResult {
  kAnonymity: number;
  rows: Array<{
    countryCode: string;
    assessments: number;
    parameters: Array<{ parameter: string; mean: number; samples: number; published: boolean }>;
    withheldParameters: string[];
  }>;
  suppressedGroups: Array<{ countryCode: string; assessments: number; reason: string }>;
  provenance: { method: string; individuals: string; rule: string };
}

export interface PublicOrganization {
  name: string;
  type: string;
  slug: string;
  countryCode: string;
  createdAt: string;
  profile: {
    officialName: string | null;
    tradingName: string | null;
    logoUrl: string | null;
    coverUrl: string | null;
    sector: string | null;
    foundedAt: string | null;
    description?: string | null;
    activities?: string[];
    locations?: string[];
    partners?: string[];
    officialPhone?: string | null;
    institutionalEmail?: string | null;
    website?: string | null;
    socialLinks?: string[];
  };
}

/** Contact direct AgriKonnect Africa (`POST /public/contact`, sans compte). */
export type ContactSubject = 'PARTNERSHIP' | 'SUPPORT' | 'COOPERATIVE_PRODUCER' | 'GENERAL_INFORMATION' | 'OTHER';
export type ContactMessageStatus = 'NEW' | 'READ' | 'ARCHIVED';

export interface SiteContactPayload {
  fullName: string;
  email: string;
  phone?: string;
  subject: ContactSubject;
  message: string;
  /** Pot de miel anti-spam : doit rester vide. */
  website?: string;
}

export interface SiteContactReceipt {
  id: string;
  receivedAt: string;
}

/** Message de contact lu par l'administration (`admin.contact`). */
export interface AdminContactMessage {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  subject: ContactSubject;
  message: string;
  locale: string | null;
  status: ContactMessageStatus;
  handledById: string | null;
  handledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactFarmPayload {
  name?: string;
  email?: string;
  phone?: string;
  message: string;
  /** Pot de miel anti-spam : doit rester vide. */
  website?: string;
}

// ─── Données métier (session requise) ─────────────────────────

export interface MarketPrice {
  id: string;
  cropId: string;
  market: string;
  city: string | null;
  countryCode: string;
  price: number;
  currency: string;
  unit: string;
  observedAt: string;
  source: string;
  sourceLabel: string | null;
  createdAt: string;
}

export interface PriceListResult {
  items: MarketPrice[];
  available?: boolean;
  message?: string;
  count?: number;
  period?: { from: string; to: string };
  sources?: string[];
}

export interface PriceSeriesPoint {
  observedAt: string;
  price: number;
  market: string;
  source: string;
}

export interface PriceSeriesResult {
  cropId: string;
  available: boolean;
  points: PriceSeriesPoint[];
  message?: string;
  average?: number;
  min?: number;
  max?: number;
}

export interface WeatherRecord {
  id: string;
  plotId: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  observedAt: string;
  source: string;
  confidence: string | null;
  payload: Record<string, unknown>;
}

export interface WeatherForPlot {
  plotId: string;
  available: boolean;
  message?: string;
  actionSuggestion?: string;
  latest?: { observedAt: string; source: string; confidence: string | null; payload: Record<string, unknown> };
  records?: WeatherRecord[];
  freshness?: { ageHours: number; stale: boolean; warning: string | null };
}

export interface Tender {
  id: string;
  buyerOrgId: string;
  title: string;
  description: string | null;
  cropId: string | null;
  quantity: number;
  unit: string;
  quality: string | null;
  destinationCountry: string;
  certifications: string[];
  deadline: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface TenderListResult {
  items: Tender[];
  total: number;
}

export interface Farm {
  id: string;
  name: string;
  slug: string;
  farmType: string;
  description: string | null;
  countryCode: string;
  province: string | null;
  territory?: string | null;
  sector?: string | null;
  village?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  managerName?: string | null;
  photos?: string[];
  totalAreaHa: number | null;
  isPublic: boolean;
  verificationStatus: string | null;
  source: string;
  updatedAt: string;
}

export type GeometryType = 'POINT' | 'POLYGON' | 'MULTIPOLYGON';

export interface Plot {
  id: string;
  /** Code traçable stable (PLT-<pays>-…), imprimable en QR (V2/V9). */
  code?: string;
  countryCode?: string | null;
  province?: string | null;
  farmId: string;
  name: string;
  soilType?: string | null;
  description?: string | null;
  areaHa: number | null;
  geometryType: GeometryType;
  geometry: unknown;
  latitude: number | null;
  longitude: number | null;
  currentCropId: string | null;
  plantingDate: string | null;
  status: string;
  version?: number;
  source: string;
  updatedAt: string;
}

export interface Production {
  id: string;
  /** Code de lot stable (LOT-<pays>-<année>-…) : référence de la récolte en V2/V5/V9. */
  lotCode?: string;
  countryCode?: string | null;
  farmId: string;
  plotId: string | null;
  cropId: string;
  harvestedAt: string;
  season: string;
  quantity: number;
  unit: string;
  quantityKg: number | null;
  quality: string | null;
  lossesQuantity?: number | null;
  observations?: string | null;
  yieldPerHa?: number | null;
  destination: string | null;
  /** `declared` = déclarée, toute autre valeur = mesurée/vérifiée. */
  source: string;
  canEdit?: boolean;
  createdAt: string;
  updatedAt: string;
  /** Relations incluses par GET /productions et GET /productions/:id. */
  crop?: { id: string; slug: string; names: Partial<Record<'fr' | 'en', string>> };
  plot?: { id: string; name: string; areaHa?: number | null };
  farm?: { id: string; name: string };
}

/** POST /productions : PROD-02 renvoie la conversion d'unité appliquée. */
export interface ProductionCreated {
  production: Production;
  computed: { yieldPerHa: number | null };
  conversion: {
    quantityKg: number | null;
    convertible: boolean;
    message: string | null;
  };
}

/** GET /productions/stats : agrégats réels (PROD-03), source toujours `declared`. */
export interface ProductionStatsSeries {
  key: string;
  label: string;
  records: number;
  quantityKg: number;
  convertibleRecords: number;
  units: Record<string, number>;
}

export interface ProductionStats {
  groupBy: 'crop' | 'plot' | 'month' | 'year';
  filters: { farmId: string | null; season: string | null; from: string | null; to: string | null };
  totals: {
    records: number;
    quantityKg: number;
    /** Les unités non convertibles ne sont pas additionnées : on ne fabrique pas de total. */
    recordsWithoutKg: number;
  };
  series: ProductionStatsSeries[];
  source: string;
}

export interface Crop {
  id: string;
  slug: string;
  names: Record<string, string> | null;
  commonName?: string;
  scientificName?: string | null;
  botanicalFamily?: string | null;
  category?: string;
  cycleDurationDays?: number | null;
  waterNeeds?: string | null;
  soilPreferences?: string | null;
  referenceYield?: number | null;
  scientificSource?: string | null;
  seasonMonths?: number[];
}

/** Un paramètre de sol, tel que renvoyé par le backend (SOIL-01 → SOIL-03). */
export interface SoilParameter {
  key: string;
  /** Valeur brute conservée telle quelle (ex. « limono-argileux »). */
  value: string;
  numericValue: number | null;
  unit: string | null;
  /** declared | estimated | derived | measured_lab | measured_sensor | satellite | photo_interpreted | third_party_verified */
  source: string;
  sourceLabel: string;
  /** ✔ mesuré / ≈ déclaré — CDC §11.6. */
  flag: 'measured' | 'estimated';
  method: string | null;
  confidence: string;
  measuredAt: string | null;
  labReportId: string | null;
}

export interface SoilAssessment {
  id: string;
  plotId: string;
  countryCode: string;
  assessedAt: string;
  notes: string | null;
  source: string;
  version: number;
  parameters: SoilParameter[];
}

/** GET /plots/:id/soil-assessments */
export interface SoilAssessmentList {
  items: SoilAssessment[];
  displayRules: { measured: string; estimated: string; note: string };
  emptyMessage: string | null;
}

/** Profil fusionné multi-sources (SOIL-10 → SOIL-13). */
export interface SoilFusedParameter {
  value: string;
  numericValue: number | null;
  unit: string | null;
  source: string;
  confidence: string;
  measuredAt: string;
  assessmentId: string;
  alternatives: Array<{ value: string; numericValue: number | null; source: string; measuredAt: string }>;
}

/** GET /plots/:id/soil-profile */
export interface SoilProfileResult {
  plotId: string;
  assessment: SoilAssessment | null;
  fusedProfile: Record<string, SoilFusedParameter>;
  sourcesUsed: string[];
  sourcePriority: Array<{ source: string; rank: number }>;
  missingParameters: string[];
  displayRules: { measured: string; estimated: string; note: string };
  /** Avertissement systématique : en V1 le système ne conclut pas. */
  disclaimer: string;
}

/** Ligne brute d'un paramètre de sol (relation Prisma, sans libellé d'affichage). */
export interface SoilParameterRow {
  id: string;
  key: string;
  value: string;
  numericValue: number | null;
  unit: string | null;
  source: string;
  method: string | null;
  confidence: string;
  measuredAt: string | null;
  labReportId: string | null;
}

/** Analyse de sol telle qu'incluse dans GET /plots/:id (non mise en forme). */
export interface SoilAssessmentRow {
  id: string;
  plotId: string;
  countryCode: string;
  assessedAt: string;
  notes: string | null;
  source: string;
  version: number;
  parameters: SoilParameterRow[];
}

/** Historique cultural (PLOT-03 / SOIL-03). */
export interface PlotCropHistory {
  id: string;
  plotId: string;
  cropId: string;
  season: string;
  year: number;
  plantedAt: string | null;
  harvestedAt: string | null;
  declaredYield: number | null;
  unit: string | null;
  notes: string | null;
  source: string;
  version: number;
  crop?: { id: string; slug: string; names: Partial<Record<'fr' | 'en', string>> };
}

export interface CropHistoryTimelineEntry {
  id: string;
  label: string;
  year: number;
  season: string;
  cropId: string;
  plantedAt: string | null;
  harvestedAt: string | null;
  declaredYield: number | null;
  unit: string | null;
  source: string;
}

export interface CropHistoryResult {
  items: PlotCropHistory[];
  timeline: CropHistoryTimelineEntry[];
}

/** GET /plots/:id — parcelle avec ses relations. */
export interface PlotDetail extends Plot {
  farm: { id: string; name: string; slug: string; countryCode: string; province: string | null };
  currentCrop: Crop | null;
  histories: PlotCropHistory[];
  media: Array<{ id: string; url: string; kind: string; position: number }>;
  soilAssessments: SoilAssessmentRow[];
}

/** État du moteur géospatial Python (GET /geospatial/health). */
export interface EngineHealth {
  available: boolean;
  engine: string;
  version: string | null;
  latencyMs: number;
  url: string;
  error?: string;
}

export interface GeospatialHealth {
  engine: EngineHealth;
  methodVersion: string;
  ready: boolean;
  note: string;
}

/** Diagnostic de sol persisté (table `soil_diagnostics`). */
export interface SoilDiagnosticRecord {
  id: string;
  plotId: string;
  countryCode: string | null;
  engine: string;
  engineVersion: string;
  methodVersion: string;
  /** Compte des entrées seulement : aucune matrice de pixels n'est stockée. */
  inputs: Record<string, unknown>;
  /** Sortie complète du moteur (fusion, profils, indices…). */
  result: Record<string, unknown>;
  confidence: number | null;
  confidenceLevel: string | null;
  sourcesUsed: string[];
  source: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Ligne de GET /plots/:plotId/soil-diagnosis (projection réduite). */
export interface SoilDiagnosticSummary {
  id: string;
  engine: string;
  engineVersion: string;
  methodVersion: string;
  confidence: number | null;
  confidenceLevel: string | null;
  sourcesUsed: string[];
  createdAt: string;
}

export interface SoilDiagnosticList {
  items: SoilDiagnosticSummary[];
  total: number;
  limit: number;
}

/** POST /plots/:plotId/soil-diagnosis */
export interface SoilDiagnosisComputed {
  diagnosis: SoilDiagnosticRecord;
  engine: EngineHealth;
  plot: { id: string; name: string; areaHa: number | null };
  disclaimer: string | null;
}

/** GET /plots/:plotId/soil-diagnosis/latest — 404 si aucun diagnostic. */
export interface SoilDiagnosisLatest {
  diagnosis: SoilDiagnosticRecord;
}

// ─── Intelligence agronomique (S2/S3 — SOIL-04 → SOIL-14) ─────

/** Un critère évalué par le jeu de règles : `met: null` = donnée absente. */
export interface SuitabilityReason {
  label: string;
  expected: string;
  observed: string | null;
  unit?: string | null;
  source?: string | null;
  met: boolean | null;
  reason?: string;
}

export type SuitabilityLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENTLY_DOCUMENTED';

export interface Suitability {
  id: string;
  plotId: string;
  cropId: string;
  level: SuitabilityLevel;
  levelLabel: string;
  ruleSetVersion: string;
  ruleSetId: string | null;
  confidence: string;
  coverage: number | null;
  reasons: SuitabilityReason[];
  missingData: Array<{ key: string; expected: string }>;
  usedData: { sources: string[]; parameterCount: number };
  generatedAt: string;
  disclaimer: string;
  /** SOIL-08 — réponse « pourquoi ? » prête à afficher. */
  explanation: {
    summary: string;
    satisfied: string[];
    unsatisfied: string[];
    missing: string[];
  };
}

export interface SuitabilityList {
  items: Suitability[];
  count: number;
}

export interface RotationStep {
  year: number;
  cropSlug: string;
  family: string | null;
  rationale: string | null;
  checks: string[];
}

export interface RotationPlan {
  id: string;
  plotId: string;
  horizonYears: number;
  ruleSetVersion: string;
  steps: {
    sequence: RotationStep[];
    ruleSetId: string;
    zone: string;
    assumptions: string[];
  };
  alternatives: { options: string[] };
  /** PROPOSED tant qu'aucune décision humaine n'est enregistrée. */
  status: 'PROPOSED' | 'ACCEPTED' | 'REJECTED' | string;
  disclaimer: string;
  createdAt: string;
}

export interface RotationPlanList {
  items: RotationPlan[];
  count: number;
}

export interface FarmingPlanEntry {
  year: number;
  cropSlug: string | null;
  activity: string;
  window: { startMonth: number; endMonth: number };
  rationale: string | null;
}

export interface FarmingPlanCheckpoint {
  year: number;
  activity: string;
  window: { startMonth: number; endMonth: number };
  metric: string | null;
}

export interface FarmingPlan {
  id: string;
  plotId: string;
  rotationPlanId: string | null;
  horizonYears: number;
  calendar: { entries: FarmingPlanEntry[]; ruleSetVersion: string };
  checkpoints: { items: FarmingPlanCheckpoint[] };
  createdAt: string;
}

export interface FarmingPlanList {
  items: FarmingPlan[];
  count: number;
}

/** SOIL-14 — toujours une fourchette, jamais un chiffre unique. */
export interface YieldEstimate {
  id: string;
  plotId: string;
  cropId: string;
  lowKg: number;
  highKg: number;
  pointKg: number;
  uncertaintyPct: number;
  assumptions: {
    areaHa: number;
    lowKgPerHa: number;
    highKgPerHa: number;
    adequacyFactor: number;
    note: string;
  };
  sources: {
    ruleSetVersion: string;
    soilSources: string[];
    assessmentCount: number;
  };
  method: string;
  ruleSetVersion: string;
  disclaimer: string;
  createdAt: string;
  range: { lowKg: number; pointKg: number; highKg: number; uncertaintyPct: number };
}

export interface YieldEstimateList {
  items: YieldEstimate[];
  count: number;
}

// ─── Marché : annonces, demandes, offres, commandes (V2/V3) ───

export interface Listing {
  id: string;
  organizationId: string;
  type: string;
  cropId: string | null;
  title: string;
  description: string | null;
  quantity: number;
  unit: string;
  quality: string | null;
  indicativePrice: number | null;
  currency: string;
  countryCode: string;
  province: string | null;
  latitude: number | null;
  longitude: number | null;
  availableFrom: string | null;
  availableTo: string | null;
  certifications: string[];
  conditions: string | null;
  status: string;
  source: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  crop?: { id: string; slug: string; names: Partial<Record<'fr' | 'en', string>> } | null;
  organization?: { id: string; name: string; type: string } | null;
}

export interface PurchaseRequest {
  id: string;
  buyerOrgId: string;
  cropId: string;
  title: string;
  description: string | null;
  quantity: number;
  unit: string;
  quality: string | null;
  budgetPrice: number | null;
  currency: string;
  deliveryCountry: string;
  deliveryProvince: string | null;
  neededBy: string | null;
  conditions: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  crop?: { id: string; slug: string; names: Partial<Record<'fr' | 'en', string>> } | null;
}

export interface Offer {
  id: string;
  requestId: string | null;
  listingId: string | null;
  sellerOrgId: string;
  price: number;
  currency: string;
  quantity: number;
  unit: string;
  conditions: string | null;
  status: string;
  validUntil: string | null;
  createdAt: string;
  updatedAt: string;
  seller?: { id: string; name: string } | null;
}

export interface Order {
  id: string;
  number: string;
  buyerOrgId: string;
  sellerOrgId: string;
  listingId: string | null;
  requestId: string | null;
  offerId: string | null;
  /** Instantané figé à la commande : prix et quantités ne varient plus. */
  snapshot: Record<string, unknown>;
  status: string;
  paymentStatus: string;
  delivery: Record<string, unknown> | null;
  totalAmount: number | null;
  currency: string;
  placedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface OrderEvent {
  id: string;
  orderId: string;
  from: string | null;
  to: string;
  actorId: string | null;
  actorOrgId: string | null;
  reason: string | null;
  at: string;
}

export interface Dispute {
  id: string;
  orderId: string;
  openedByOrgId: string;
  reason: string;
  evidence: unknown;
  status: string;
  moderatorId: string | null;
  decision: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  organizationId: string;
  label: string;
  cropId: string | null;
  unit: string;
  lowStockThreshold: number | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  stock?: number;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  type: string;
  quantity: number;
  unit: string;
  reason: string | null;
  at: string;
}

export interface Review {
  id: string;
  orderId: string;
  authorOrgId: string;
  targetOrgId: string;
  rating: number;
  comment: string | null;
  response: string | null;
  status: string;
  createdAt: string;
}

export interface ReputationResult {
  organizationId: string;
  reviews: Review[];
  average: number | null;
  count: number;
}

// ─── Messagerie (MSG-01 → MSG-05) ─────────────────────────────

export type ConversationSubject = 'LISTING' | 'ORDER' | 'TRANSPORT' | 'DISPUTE' | 'PROJECT';

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderOrgId: string;
  body: string;
  attachments: string[];
  /** URL signées des pièces jointes, alignées sur `attachments` (null si non signable). */
  attachmentUrls?: Array<string | null>;
  readBy: string[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  subjectType: ConversationSubject | null;
  subjectId: string | null;
  participantOrgIds: string[];
  status: string;
  createdAt: string;
  updatedAt: string;
  unread: number;
  lastMessage: MessageItem | null;
  otherParticipants: string[];
}

export interface ConversationListResult {
  items: Conversation[];
  total: number;
  page: number;
  limit: number;
  totalUnread: number;
}

/**
 * Réponse de GET /messaging/conversations/:id/messages : `{ conversation, messages }`
 * (pagination `hasMore` / `nextCursor` dans `meta`). Même lecture que Mobile.
 */
export interface ConversationThreadResult {
  conversation?: { id: string; subjectType?: string; subjectId?: string | null; status?: string };
  messages: MessageItem[];
}

// ─── Coopératives & organisations ─────────────────────────────

export interface Cooperative {
  id: string;
  organizationId: string;
  legalStatus: string | null;
  foundedYear: number | null;
  description: string | null;
  province: string | null;
  territory: string | null;
  createdAt: string;
  updatedAt: string;
  organization?: { id: string; name: string; slug: string | null; countryCode: string } | null;
}

export interface CooperativeMember {
  id: string;
  cooperativeId: string;
  memberUserId: string;
  memberOrganizationId: string | null;
  status: string;
  joinedAt: string | null;
  consentScopes: string[];
  consentRecordedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; firstName: string; lastName: string; email: string | null } | null;
}

export interface CooperativeUserMembership {
  id: string;
  status: string;
  joinedAt: string | null;
  consentScopes: string[];
  cooperative: {
    id: string;
    organizationId: string;
    organization: { id: string; name: string; slug: string | null; countryCode: string; province: string | null };
  };
}

/**
 * GET /cooperatives/:id/overview — agrégats soumis au consentement.
 *
 * Rien n'est agrégé sans accord explicite : chaque bloc porte sa `scope`, et les
 * volumes de production sont marqués `source: 'declared'`. Les compteurs sont des
 * consentements par portée, pas des statuts de compte.
 */
export interface CooperativeOverview {
  members: { total: number; withPlotsConsent: number; withProductionsConsent: number };
  farms: { count: number; scope: string };
  plots: { count: number; totalAreaHa: number; scope: string };
  productions: {
    byCrop: Array<{ cropId: string; crop: string; records: number; quantityKg: number }>;
    scope: string;
    source: string;
  };
  crops: Array<{ id: string; name: string }>;
}

export interface OrganizationSummary {
  id: string;
  type: string;
  name: string;
  slug: string | null;
  description: string | null;
  profileDetails: OrganizationProfileDetails | null;
  settings: OrganizationSettings | null;
  countryCode: string;
  province?: string | null;
  currency?: string | null;
  city?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
  documents?: string[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface OrganizationProfileDetails {
  city?: string;
  address?: string;
  phone?: string;
  email?: string;
  documents?: string[];
  officialName?: string;
  tradingName?: string;
  logoUrl?: string;
  coverUrl?: string;
  sector?: string;
  foundedAt?: string;
  registrationCountry?: string;
  headquartersAddress?: string;
  legalForm?: string;
  registrationNumber?: string;
  taxIdentifier?: string;
  legalRepresentative?: string;
  officialPhone?: string;
  institutionalEmail?: string;
  website?: string;
  socialLinks?: string[];
  activities?: string[];
  locations?: string[];
  partners?: string[];
}

export interface OrganizationSettings {
  defaultLocale?: 'fr' | 'en';
  publicProfile?: boolean;
  publicFields?: string[];
  memberInvitesAllowed?: boolean;
}

export interface InvestorProfile {
  displayName: string;
  sectors: string[];
  countries: string[];
  ticketMin: number | null;
  ticketMax: number | null;
  currency: string;
  preferences: Record<string, unknown> | null;
  mfaEnabled: boolean;
  verifiedAt: string | null;
}

export interface InvestorProfileResult {
  profile: InvestorProfile;
  access: { verified: boolean; mfaEnabled: boolean; dataRoomAccess: boolean; requirements?: string[] };
  disclaimer?: string;
}

export interface AccountExport {
  exportedAt: string;
  profile: Record<string, unknown>;
  memberships: Array<Record<string, unknown>>;
  investorProfile: InvestorProfile | null;
  notificationPreferences: Array<Record<string, unknown>>;
  smsConsents: Array<Record<string, unknown>>;
}

export interface Membership {
  id: string;
  userId: string;
  organizationId: string;
  roles: string[];
  status: string;
  joinedAt: string;
  consentScopes: string[] | null;
  user?: { id: string; firstName: string; lastName: string; email: string | null } | null;
  organization?: OrganizationSummary | null;
}

// ─── Vérification, certifications, IA ─────────────────────────

export interface Verification {
  id: string;
  subjectType: string;
  subjectId: string;
  organizationId: string;
  level: string;
  status: string;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Levée R1 — forme RÉELLE renvoyée par `GET /admin/verifications`
   * (verification.service#listForReview : `include documents → document`).
   * Métadonnées seulement : aucune route V1 ne délivre le fichier (réserve RK1).
   */
  documents?: Array<{
    verificationId?: string;
    documentId?: string;
    document?: { id: string; name: string; category?: string | null; mimeType?: string | null };
  }>;
}

export interface Certification {
  id: string;
  organizationId: string;
  type: string;
  issuer: string;
  reference: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  documentId: string | null;
  status: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiAnalysis {
  id: string;
  organizationId: string;
  userId: string;
  type: string;
  status: string;
  plotId: string | null;
  prompt: string | null;
  promptVersion: string | null;
  provider: string | null;
  model: string | null;
  output: Record<string, unknown> | null;
  confidence: number | null;
  /** Avertissement systématique : l'IA ne remplace pas un agronome (AI-10). */
  disclaimer: string | null;
  escalatedTo: string | null;
  escalatedAt: string | null;
  feedback: Record<string, unknown> | null;
  consentGiven: boolean;
  tokensUsed: number | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Invest (V4) ──────────────────────────────────────────────

export interface Project {
  id: string;
  organizationId: string;
  title: string;
  slug: string;
  sector: string;
  countryCode: string;
  province: string | null;
  description: string | null;
  existingAreaHa: number | null;
  targetAreaHa: number | null;
  currentProduction: number | null;
  projectedProduction: number | null;
  fundingNeed: number | null;
  ownContribution: number | null;
  durationMonths: number | null;
  milestones: unknown;
  team: unknown;
  market: unknown;
  risks: unknown;
  impact: unknown;
  fieldStatus: string;
  linkedData: unknown;
  status: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface FundingRequest {
  id: string;
  projectId: string;
  partnerOrgId: string | null;
  partnerName: string | null;
  consentId: string;
  consentAt: string;
  contentSnapshot: Record<string, unknown> | null;
  status: string;
  transmittedAt: string | null;
  createdAt: string;
}

export interface ProgressReport {
  id: string;
  projectId: string;
  period: string;
  production: unknown;
  progress: unknown;
  expenses: unknown;
  photos: string[];
  publishedAt: string;
  createdBy: string | null;
}

export interface ImpactReport {
  id: string;
  projectId: string;
  period: string;
  indicators: Record<string, unknown>;
  source: string;
  publishedAt: string;
}

// ─── Développeurs (API clients & clés) ────────────────────────

export interface ApiKeyItem {
  id: string;
  clientId: string;
  label: string;
  prefix: string;
  status: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface ApiClient {
  id: string;
  organizationId: string;
  name: string;
  contactEmail: string | null;
  scopes: string[];
  status: string;
  dataPurpose: string | null;
  purposeApprovedAt: string | null;
  approvedBy: string | null;
  createdAt: string;
  keys?: ApiKeyItem[] | undefined;
}

export interface ApiKeyCreated {
  key: ApiKeyItem;
  /** La clé complète n'est renvoyée qu'à la création. */
  secret: string;
}

export interface ApiUsageResult {
  clientId: string;
  routes: Array<{ route: string; calls: number; errors: number }>;
  total: number;
  window: { days: number };
}

// ─── Transport ────────────────────────────────────────────────

export interface TransportRequest {
  id: string;
  orderId: string;
  requesterOrgId: string;
  pickup: Record<string, unknown> | null;
  dropoff: Record<string, unknown> | null;
  status: string;
  transporterOrgId: string | null;
  proof: unknown;
  createdAt: string;
  updatedAt: string;
}

// ─── Insights agrégés (INS-01 → INS-04, k-anonymat) ───────────

/** Un indicateur publié porte toujours source, méthode et horodatage. */
export interface InsightIndicator {
  /** `null` = non publiable (groupe trop petit) : jamais remplacé par 0. */
  value: number | null;
  unit: string | null;
  source: string;
  method: string;
  computedAt: string;
  reason?: string;
}

export interface InsightsOverview {
  countryCode: string;
  indicators: Record<string, InsightIndicator>;
  disclosure: {
    empty?: boolean;
    message?: string;
    minGroupSize: number;
  };
}

export interface InsightsCrops {
  countryCode: string;
  crops: Array<{
    crop: { id: string; slug: string | null; names: Partial<Record<'fr' | 'en', string>> | null };
    organizations: number;
    volumeKg: number;
    source: string;
    method: string;
  }>;
  suppressed: number;
  suppressedNote: string | null;
  minGroupSize: number;
  disclosure: { personalData: string; caveat: string };
}

export interface InsightsActivity {
  countryCode: string;
  window: number;
  /** Vide si le k-anonymat n'est pas atteint sur la fenêtre. */
  series: Array<{ period: string; listings: number; orders: number; projects: number }>;
  suppressedReason?: string;
  provenance: { source: string; method: string; computedAt: string };
  minGroupSize: number;
}

export interface InsightsDisclosurePolicy {
  minGroupSize: number;
  rules: string[];
  forbidden: string[];
}

// ─── Notifications (NOTIF-01 → NOTIF-03) ──────────────────────

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH' | 'SMS';

// ─── Consentement SMS (canal d'alerte primaire) ────────────────

/**
 * État d'un consentement SMS.
 *
 * `WITHDRAWN` n'est pas supprimé de la base : la trace est la preuve que
 * l'envoi a cessé, et qu'il avait commencé quelque part.
 */
export type SmsConsentStatus = 'GRANTED' | 'WITHDRAWN';

export interface SmsConsent {
  id: string;
  /** Usage couvert : `ALERT` (alertes agronomiques), `OTP` (codes)… */
  purpose: string;
  status: SmsConsentStatus;
  /** Où le consentement a été donné : `IN_APP`, `IMPORT`… */
  method: string;
  grantedAt: string;
  withdrawnAt: string | null;
  /** Version du texte présenté. Un texte modifié exige un nouveau consentement. */
  noticeVersion: string | null;
}

export interface SmsConsentListResult {
  items: SmsConsent[];
  count: number;
  /**
   * Toujours `false` en RDC : Twilio n'y propose pas de SMS bidirectionnel,
   * donc aucun STOP/HELP par réponse au message.
   */
  twoWaySupported: boolean;
  /** Comment se désinscrire, rappelé par l'API plutôt que recopié par écran. */
  optOutNotice: string;
}


export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  channel: NotificationChannel;
  payload: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

/** GET /notifications → { items, unreadCount } + meta de pagination. */
export interface NotificationListResult {
  items: NotificationItem[];
  unreadCount: number;
}

export interface NotificationPreference {
  id: string;
  userId: string;
  type: string;
  channel: NotificationChannel;
  enabled: boolean;
}

/** Absence de ligne = valeur par défaut activée (opt-out explicite). */
export interface NotificationPreferencesResult {
  preferences: NotificationPreference[];
  default: { enabled: boolean };
}

// ─── Capteurs IoT (IOT-01 → IOT-04) ───────────────────────────

/** Une mesure capteur, telle qu'ingérée (aucune interpolation). */
export interface SensorReading {
  id: string;
  deviceId: string;
  metric: string;
  value: number;
  unit: string | null;
  quality: string | null;
  at: string;
  createdAt: string;
}

/** Ligne d'appareil renvoyée par GET /iot/devices. */
export interface IotDevice {
  id: string;
  label: string;
  plotId: string | null;
  status: string;
  lastSeenAt: string | null;
  /** Muet depuis plus de 24 h : signalé, jamais présenté comme actif. */
  silent: boolean;
  lastReading: SensorReading | null;
  keyRotatedAt: string | null;
}

export interface IotDeviceList {
  items: IotDevice[];
}

/** Enregistrement complet (sans le hash de clé, jamais renvoyé). */
export interface IotDeviceRecord {
  id: string;
  organizationId: string;
  plotId: string | null;
  label: string;
  serialNumber: string | null;
  status: string;
  thresholds: Record<string, { min?: number; max?: number }> | null;
  lastSeenAt: string | null;
  keyRotatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** POST /iot/devices — la clé n'est visible qu'à cet instant. */
export interface IotDeviceRegistered {
  device: IotDeviceRecord;
  deviceKey: string;
}

export interface IotKeyRotated {
  deviceId: string;
  deviceKey: string;
  warning: string;
}

/** GET /iot/devices/:id/readings — fenêtre, mesures et trous détectés. */
export interface IotReadingsResult {
  device: {
    id: string;
    label: string;
    plotId: string | null;
    thresholds: Record<string, { min?: number; max?: number }> | null;
  };
  readings: SensorReading[];
  window: { since: string; hours: number };
  gaps: Array<{ from: string; to: string; minutes: number }>;
}

// ─── Agriculture de précision (PRE-01 → PRE-03) ───────────────

/** Une zone calculée : géométrie jamais inventée, `basis` liste les sources. */
export interface ManagementZoneEntry {
  index: number;
  label: string;
  geometry: unknown | null;
  basis: string[];
  recommendation: string | null;
}

export interface ManagementZoneVersion {
  id: string;
  methodVersion: string;
  computedAt: string;
  zones: ManagementZoneEntry[];
  sources: {
    available: Array<Record<string, unknown>>;
    missing: string[];
  };
}

/** GET /plots/:plotId/management-zones — historique versionné, jamais réécrit. */
export interface ManagementZoneList {
  plotId: string;
  versions: ManagementZoneVersion[];
  versioning: string;
}

/** POST /plots/:plotId/management-zones */
export interface ManagementZoneComputed {
  managementZones: {
    id: string;
    plotId: string;
    methodVersion: string;
    computedAt: string;
    zones: ManagementZoneEntry[];
    sources: ManagementZoneVersion['sources'];
  };
  justification: {
    methodVersion: string;
    sources: Array<Record<string, unknown>>;
    rule: string;
    requiresFieldValidation: boolean;
  };
}

export interface PrecisionReport {
  id: string;
  plotId: string;
  generatedAt: string;
  pdfKey: string | null;
  ruleSetVersion: string | null;
  methodVersion: string | null;
  validatedBy: string | null;
  validatedAt: string | null;
  validated: boolean;
  /** PRE-03 : PROPOSITION_NON_VALIDEE tant qu'aucun agronome n'a validé. */
  status: 'VALIDATED_BY_AGRONOMIST' | 'PROPOSITION_NON_VALIDEE';
}

export interface PrecisionReportList {
  plotId: string;
  reports: PrecisionReport[];
}

export interface PrecisionReportCreated {
  report: PrecisionReport;
  status: string;
  disclaimer: string;
}

export interface PrecisionReportValidated {
  report: PrecisionReport;
  validated: true;
  notice: string;
}

// ─── Pagination d'entrée ──────────────────────────────────────

export interface PageQuery {
  page?: number;
  limit?: number;
  search?: string;
  countryCode?: string;
  province?: string;
  cropId?: string;
  locale?: 'fr' | 'en';
}

// ─── Satellite ────────────────────────────────────────────────
//
// Le backend distingue trois modes de donnée (`REAL`, `CONFIGURATION`,
// `SIMULATED`). Un équipement simulé ne doit jamais être présenté comme
// physiquement connecté : `mode` est donc conservé et affiché.

export type DataMode = 'REAL' | 'CONFIGURATION' | 'SIMULATED';
export type Confidence = 'high' | 'medium' | 'low';

export interface SatelliteSource {
  id: string;
  mission: string;
  sensor: string;
  cloudInsensitive: boolean;
  /** Un satellite ne mesure jamais le sous-sol : toujours `false`. */
  measuresSubsurface: boolean;
  confidence: Confidence;
  role: string;
}

export interface SatelliteSettings {
  provider: string;
  enabled: boolean;
  providers: string[];
  refreshHours: number;
  sceneLookbackDays: number;
  primaryMoistureSource: string;
  cloudCoverRejectPct: number;
  sources: SatelliteSource[];
  subsoilCaveat?: string;
}

export interface SatelliteObservation {
  id: string;
  plotId: string;
  provider: string;
  index: string;
  value: number;
  observedAt: string;
  cloudCover: number | null;
  confidence: Confidence;
  mode: DataMode;
  createdAt: string;
}

export interface SatelliteObservationList {
  plotId: string;
  items: SatelliteObservation[];
  count: number;
  settings: SatelliteSettings;
  /** Rappel contractuel : ces valeurs ne décrivent pas le sous-sol. */
  measuresSubsurface: false;
}

export interface SatelliteAcquisition {
  plotId: string;
  acquired: boolean;
  rejected?: boolean;
  reason?: string;
  observation?: SatelliteObservation;
  provider?: string;
  mode?: DataMode;
}

// ─── Synchronisation hors-ligne ───────────────────────────────

export interface SyncCollection {
  name: string;
  operations: string[];
  softDelete: boolean;
  idempotentBy: string;
  concurrency: string;
}

export interface SyncCollectionsResult {
  collections: SyncCollection[];
}

export interface SyncPull {
  since: string;
  cursor: string | null;
  hasMore: boolean;
  counts: Record<string, number>;
  changes: Record<string, Array<Record<string, unknown>>>;
  policy: { softDelete: boolean; tombstones: string; conflictResolution: string };
}

export type SyncOperationResult = 'APPLIED' | 'CONFLICT' | 'DUPLICATE' | 'REJECTED';

export interface SyncOperationSummary {
  opId: string;
  collection: string;
  operation: string;
  entityId: string | null;
  result: SyncOperationResult;
  appliedAt: string | null;
}

export interface SyncConflictReport {
  window: { since: string; days: number };
  conflicts: Array<Record<string, unknown>>;
  operations: SyncOperationSummary[];
  policy: string;
}

export interface SyncOperationOutcome {
  opId: string;
  result: SyncOperationResult;
  entityId?: string | null;
  reason?: string;
}

export interface SyncPushResult {
  results: SyncOperationOutcome[];
  summary: { received: number; applied: number; skipped: number; conflicts: number };
  /**
   * SYNC-04 — les conflits sont renvoyés explicitement : le serveur refuse le
   * « dernier écrivant gagne ». Aucun conflit n'est résolu en silence.
   */
  conflicts: Array<Record<string, unknown>>;
  conflictPolicy: 'lastWriterWinsRefused';
}

/** POST /projects — champs validés par le backend (zod). */
export interface ProjectCreateInput {
  /** ULID client : rend la reprise après coupure réseau explicite. */
  id?: string;
  title: string;
  sector: string;
  countryCode: string;
  province?: string;
  description?: string;
  existingAreaHa?: number;
  targetAreaHa?: number;
  currentProduction?: Record<string, unknown>;
  projectedProduction?: Record<string, unknown>;
  fundingNeed?: { amount: number; currency: string };
  ownContribution?: { amount: number; currency: string };
  durationMonths?: number;
  milestones?: Array<Record<string, unknown>>;
  team?: Array<Record<string, unknown>>;
  market?: string;
  risks?: Array<Record<string, unknown>>;
  impact?: Record<string, unknown>;
  linkedData?: Record<string, unknown>;
  fieldStatus?: Record<string, unknown>;
}

/**
 * VER-05 — critères cochés, jamais un score opaque.
 *
 * Chaque critère est un fait vérifiable (`done`), pas une note. L'interface doit
 * afficher la liste telle quelle : un « score de confiance » masquerait ce qui
 * manque réellement.
 */
export interface VerificationCriterion {
  key: string;
  label: string;
  done: boolean;
}

export interface VerificationMineResult {
  items: Verification[];
  criteria: VerificationCriterion[];
}

/** GET /organizations/:id — `shape()` côté backend. */
export interface OrganizationDetail {
  id: string;
  type: string;
  name: string;
  /** `null` pour les organisations créées à l'inscription (colonne facultative). */
  slug: string | null;
  description: string | null;
  profileDetails: OrganizationProfileDetails | null;
  settings: OrganizationSettings | null;
  countryCode: string;
  province?: string | null;
  currency?: string | null;
  city?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
  documents?: string[];
  /** Rôles de l'utilisateur courant dans cette organisation. */
  roles: string[];
  createdAt: string;
  cooperative: Record<string, unknown> | null;
}

// ─── Moteur de recommandation ─────────────────────────────────
//
// Une recommandation n'est jamais devinée : sans données suffisantes le backend
// renvoie `status: 'INSUFFICIENT_DATA'` et aucun classement. `PENDING` signifie
// « proposition de remplacement en attente de décision » — l'ancienne reste
// ACTIVE tant que celle-ci n'est pas acceptée.

export type RecommendationStatus =
  | 'ACTIVE'
  | 'SUPERSEDED'
  | 'REJECTED'
  | 'COMPLETED'
  | 'INSUFFICIENT_DATA'
  | 'PENDING';

/** Une culture classée, avec ce qui a servi à la classer. */
export interface RecommendationScore {
  cropSlug: string;
  label: string;
  /**
   * Score d'**adéquation** de 0 à 1 : dans quelle mesure l'état mesuré convient
   * à la culture. Ce n'est ni un rendement attendu ni une probabilité de
   * réussite.
   */
  score: number;
  /** Version du moteur ayant produit ce score — figée à l'écriture. */
  engineVersion?: string;
  /** Règle de combinaison : `MOST_LIMITING` (2.0) ou `MEAN_SATISFIED` (1.0). */
  combinationRule?: string;
  /**
   * Libellé de la règle, fourni par l'API.
   *
   * À afficher **tel quel**. Un écran qui recopie les libellés en dur n'affiche
   * rien pour une règle qu'il ne connaît pas : une règle nouvelle passerait
   * inaperçue au lieu d'être nommée.
   */
  combinationRuleLabel?: string;
  combinationRuleDescription?: string | null;
  /** `GRADED_FOUR_LIMITS` (2.0) ou `BINARY_SATISFIED` (1.0). */
  scoringModel?: string;
  scoringModelLabel?: string;
  /** Part des critères réellement évalués : sous 0.6 la culture n'est pas classée. */
  coverage: number;
  plantingWindow: Record<string, unknown> | null;
  cycleDays: number | null;
  criteria: Array<Record<string, unknown>>;
  /**
   * Critères sans donnée fiable — jamais complétés par une estimation.
   *
   * **Objets, pas chaînes.** Le type déclarait `string[]` : `.join(', ')`
   * compilait donc, et affichait `[object Object], [object Object]` à
   * l'écran. Chaque entrée porte son libellé et la raison de l'absence.
   */
  notEvaluated: NotEvaluatedCriterion[];
  /**
   * Nombre de critères réellement évalués.
   *
   * Avec la règle du facteur le plus limitant, un paramètre non mesuré est
   * ignoré : sans ce champ, un score élevé pourrait reposer sur un seul
   * critère sans que l'écran puisse le dire.
   */
  evaluatedCount?: number;
  /** Sous le minimum de critères : la culture n'est pas classable. */
  tooFewCriteria?: boolean;
}

/** Un critère écarté du calcul, avec la raison de son absence. */
export interface NotEvaluatedCriterion {
  key: string;
  label: string;
  reason: string;
  /** `NO_REFERENCE` (aucune plage fiable) ou `NO_MEASUREMENT` (aucune mesure). */
  cause: 'NO_REFERENCE' | 'NO_MEASUREMENT' | string;
}

export interface RecommendationExplanation {
  language: string;
  indicative: boolean;
  indicativeReasons: string[];
  period: { start: string; end: string; days: number };
  province: string;
  reference: {
    datasetLabel: string;
    calendarStatus: string | null;
    calendarValidated: boolean;
    rangesProvisional: boolean;
  };
  satellite?: Record<string, unknown>;
}

export interface CropRecommendation {
  id: string;
  organizationId: string;
  plotId: string;
  periodStart: string;
  periodEnd: string;
  requestedDays: number;
  status: RecommendationStatus;
  mode: DataMode;
  /** Classement, du meilleur score au moins bon. Vide si données insuffisantes. */
  scores: RecommendationScore[];
  referenceMeasurements: Record<string, unknown>;
  thresholds: Record<string, unknown>;
  decomposition: {
    methodVersion: string;
    eliminated: Array<{ cropSlug: string; label: string; reason: string }>;
    insufficientData: Array<{ cropSlug: string; label: string; coverage: number }>;
    indicativeReasons?: string[];
  } | null;
  explanation: RecommendationExplanation | null;
  /**
   * Version du moteur ayant produit ces scores, **figée à l'écriture** : si la
   * règle par défaut change, une recommandation ancienne reste lisible sous la
   * règle qui l'a produite.
   */
  ruleSetVersion: string | null;
  modelVersionId: string | null;
  confidence: number | null;
  /** Provenance de chaque mesure ayant fondé le calcul. */
  sources: string[];
  insufficiencyReason: string | null;
  createdAt: string;
}

export interface RecommendationList {
  items: CropRecommendation[];
  count: number;
}

export interface RecommendationCreated {
  recommendation: CropRecommendation;
  /** `true` quand les plages agronomiques utilisées sont provisoires. */
  indicative: boolean;
  indicativeReasons: string[];
  /**
   * Version du moteur et règle de combinaison ayant produit les scores.
   *
   * Sans elles, un pourcentage est ininterprétable : 62 % en moyenne de verdicts
   * binaires et 62 % en minimum de scores gradués ne disent pas la même chose.
   */
  engineVersion: string;
  scoringModel: string;
  scoringModelLabel: string;
  combinationRule: string;
  combinationRuleLabel: string;
  combinationRuleDescription: string | null;
  /**
   * Rappel porté par chaque résultat : le score mesure une **adéquation**, ce
   * n'est ni un rendement attendu ni une probabilité de réussite. À afficher
   * tel quel, pas à reformuler.
   */
  scoreNotice: string;
  dataMode: DataMode;
  /** Présent uniquement quand le mode n'est pas REAL : ne jamais le masquer. */
  dataModeNotice?: string;
  counts: {
    candidates: number;
    ranked: number;
    eliminated: number;
    insufficientData: number;
    readingsUsed: number;
  };
  satellite?: Record<string, unknown>;
}

export interface RecommendationDecision {
  decision: 'ACCEPTED' | 'REJECTED';
  comment?: string;
}

// ─── Alertes de seuil ─────────────────────────────────────────

export type AlertStatus = 'NEW' | 'READ' | 'HANDLED';
export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
/** `SENSOR_SILENCE` : le capteur n'a rien transmis — absence, pas mauvaise mesure. */
export type AlertSourceType = 'MEASUREMENT' | 'FORECAST' | 'SENSOR_SILENCE';

export interface ThresholdAlert {
  id: string;
  organizationId: string;
  plotId: string | null;
  recommendationId: string | null;
  parameter: string;
  sourceType: AlertSourceType;
  referenceValue: number;
  observedValue: number | null;
  deviation: number | null;
  severity: AlertSeverity;
  status: AlertStatus;
  episodeKey: string;
  channelsSent: string[];
  notifiedAt: string | null;
  lastNotifiedAt: string | null;
  notificationCount: number;
  observedAt: string | null;
  predictedBreachAt: string | null;
  /** `true` quand l'alerte anticipe un franchissement prévu, non constaté. */
  predictive: boolean;
  createdAt: string;
}

/**
 * Plage de référence qui a déclenché l'alerte, lue dans les `thresholds` de la
 * recommandation liée.
 *
 * `null` côté serveur quand la recommandation ne porte pas de seuil pour cette
 * grandeur : on peut alors dire qu'un seuil a été franchi, mais pas situer la
 * valeur observée dans une plage.
 */
export interface AlertRange {
  min: number | null;
  max: number | null;
  unit: string | null;
  /** Plage formatée par l'API (« 5,5 – 6,8 »), ou `null` si les bornes sont inconnues. */
  label: string | null;
  /**
   * `PROVISIONAL` ou `VALIDATED`. Une alerte fondée sur une plage provisoire
   * doit le dire : le seuil franchi n'est pas encore un seuil validé.
   */
  status: string | null;
  derivedFrom: string | null;
}

/**
 * Alertes telles que l'API les renvoie : la ligne `ThresholdAlert` **plus** les
 * libellés et la plage.
 *
 * **Additif** — aucun champ d'origine n'est renommé. Les libellés viennent du
 * serveur (`src/modules/alerts/alertLabels.js`) : une valeur d'enum ajoutée
 * plus tard est nommée dès qu'elle existe, alors qu'une table recopiée dans
 * chaque écran l'oublierait silencieusement.
 */
export interface DescribedAlert extends ThresholdAlert {
  sourceTypeLabel: string;
  severityLabel: string;
  statusLabel: string;
  parameterLabel: string;
  /** Unité de la grandeur, pour que « 6,1 » ne soit pas un nombre nu. */
  unit: string | null;
  range: AlertRange | null;
  /** Valeur observée formatée avec son unité, ou `null` si l'alerte n'en porte pas. */
  observedLabel: string | null;
  /** Seuil de référence formaté avec son unité. */
  referenceLabel: string;
}

/** Une valeur d'enum nommée par l'API, pour construire un filtre. */
export interface AlertFilterOption {
  value: string;
  label: string;
}

/**
 * Valeurs de filtre de la boîte d'alertes, avec leurs libellés.
 *
 * `open` n'y figure pas : c'est un booléen **exclusif** de `status` (l'API
 * renvoie 422 si les deux sont envoyés). L'écran doit donc proposer un seul
 * sélecteur d'état, pas deux.
 */
export interface AlertFilterMeta {
  sourceTypes: AlertFilterOption[];
  severities: AlertFilterOption[];
  statuses: AlertFilterOption[];
}

export interface AlertList {
  items: DescribedAlert[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  /** Alertes non traitées — évite un second aller-retour pour le compteur. */
  openCount: number;
}

// ─── Anomalies de mesure ──────────────────────────────────────

export type AnomalyStatus = 'NEW' | 'CONFIRMED' | 'DISMISSED';
export type AnomalyReason =
  | 'OUT_OF_RANGE'
  | 'IMPOSSIBLE_JUMP'
  | 'FROZEN_VALUE'
  | 'STATISTICAL_OUTLIER'
  | 'SILENT';

export interface SensorAnomaly {
  id: string;
  organizationId: string;
  deviceId: string;
  readingId: string | null;
  reason: AnomalyReason;
  severity: AlertSeverity;
  status: AnomalyStatus;
  details: Record<string, unknown>;
  episodeKey: string;
  detectedAt: string;
  /** Une donnée SIMULATED n'est jamais présentée comme une mesure physique. */
  mode: DataMode;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AnomalySettings {
  enabled: boolean;
  thresholds: Array<{ path: string; value: number | null; unit: string | null; source: string }>;
  silenceHandledBy: string;
}

/** Une détection sans assez de mesures est un 200 avec `detected: false`, pas une erreur. */
export interface AnomalyDetectionResult {
  detected: boolean;
  reason?: string;
  devicesScanned?: number;
  analysed?: number;
  anomalies?: number;
  items?: SensorAnomaly[];
}

export interface AnomalyReviewResult {
  anomaly: SensorAnomaly;
  /** `false` après un rejet : la mesure réintègre immédiatement le calcul. */
  readingExcluded: boolean;
}

// ─── Dossiers d'export ────────────────────────────────────────

export type ExportOrderStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'IN_CONTROL'
  | 'CERTIFIED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CLOSED'
  | 'CANCELLED';

export interface ExportDocument {
  id: string;
  exportOrderId: string;
  /** INVOICE · CERTIFICATE_OF_ORIGIN · PHYTOSANITARY · BILL_OF_LADING */
  type: string;
  name: string;
  storageKey: string | null;
  issuedAt: string;
}

/** Les quatre pièces obligatoires avant certification (côté serveur). */
export type RequiredDocumentType =
  | 'INVOICE'
  | 'CERTIFICATE_OF_ORIGIN'
  | 'PHYTOSANITARY'
  | 'BILL_OF_LADING';

export interface ExportOrder {
  id: string;
  reference: string;
  sellerOrgId: string;
  buyerOrgId: string | null;
  tenderId: string | null;
  status: ExportOrderStatus;
  incoterm: string | null;
  destinationCountry: string;
  logisticsPartnerOrgId: string | null;
  steps: Record<string, unknown> | null;
  totalAmount: number | null;
  currency: string;
  fxRate: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

/** `GET /exports/:id` renvoie le dossier **et** son état de conformité. */
export interface ExportOrderDetail {
  exportOrder: ExportOrder & { documents: ExportDocument[] };
  compliance: {
    required: Array<{ type: string; label: string; present: boolean }>;
    missing: string[];
    /** `true` seulement quand les quatre pièces obligatoires sont présentes. */
    canBeCertified: boolean;
  };
  finance: {
    totalAmount: number | null;
    currency: string;
    fxRate: Record<string, unknown> | null;
    /** Sans taux daté et sourcé, `amount` reste `null` : aucune conversion inventée. */
    conversion: { amount: number | null; error?: string };
  };
}

export interface ExportOrderList {
  /** Chaque ligne porte `_count.documents` : le nombre de pièces déjà rattachées. */
  items: Array<ExportOrder & { _count: { documents: number } }>;
  total: number;
  page: number;
  limit: number;
}

// ─── Référentiel agronomique ──────────────────────────────────
//
// Une plage VALIDATED fait sortir les recommandations du régime « indicatif » :
// c'est un acte engageant, qui exige un validateur nommé et une source citable.

/**
 * Nature de la provenance d'une fourchette.
 *
 * Trois valeurs seulement : attribuer un type par défaut reviendrait à inventer
 * une provenance, ce que le suivi de source doit justement empêcher.
 */
export type RangeSourceType = 'AGRONOMIST' | 'PUBLICATION' | 'PILOT';

export type RangeStatus = 'PROVISIONAL' | 'VALIDATED' | 'RETIRED';

/** Les cinq paramètres du référentiel — le vocabulaire réel des analyses de sol. */
export type RangeParameterKey = 'ph' | 'airTemperatureC' | 'moisture' | 'ec' | 'depthCm';

export interface CropAgronomicRange {
  id: string;
  organizationId: string | null;
  cropSlug: string;
  /** Nom scientifique, à titre documentaire : l'appariement se fait sur le slug. */
  scientificName: string | null;
  parameterKey: RangeParameterKey;
  minValue: number;
  maxValue: number;
  /**
   * Borne basse tolérée. `null` = non renseignée : le moteur se limite alors à
   * un verdict binaire, il n'invente pas de limite.
   */
  toleratedMin: number | null;
  /** Borne haute tolérée. Même règle que `toleratedMin`. */
  toleratedMax: number | null;
  unit: string;
  status: RangeStatus;
  /** Nature de la provenance. `null` = non déclarée. */
  sourceType: RangeSourceType | null;
  /** Source citable. Sans elle, la validation est refusée par le serveur. */
  sourceReference: string | null;
  /** À défaut de source, note expliquant l'origine et les limites. */
  sourceNote: string | null;
  /** Zone concernée par la fourchette. `null` = non circonscrite. */
  zone: string | null;
  datasetLabel: string;
  validatedBy: string | null;
  validatedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgronomicRangeList {
  items: CropAgronomicRange[];
  count: number;
}

export interface AgronomicRangeMeta {
  parameters: Array<{ key: RangeParameterKey; unit: Record<string, unknown> | null }>;
  /** Bornes physiquement plausibles par paramètre : une valeur hors bornes est refusée. */
  physicalBounds: Record<string, { min: number; max: number }>;
}

export interface AgronomicRangeImportTemplate {
  header: string[];
  example: string[];
  columns: Record<string, string[]>;
  parameters: RangeParameterKey[];
  physicalBounds: Record<string, { min: number; max: number }>;
  /** Modèle CSV directement réutilisable. */
  csv: string;
  notes: string[];
}

export interface AgronomicRangeImportResult {
  summary: {
    totalLines: number;
    created: number;
    updated: number;
    /** Une plage validée n'est jamais écrasée par un import. */
    skippedValidated: number;
    /**
     * Lignes **sans valeurs idéales**, ignorées sans être des erreurs : lignes
     * de séparation, total, ou cultures dont la fourchette n'est pas encore
     * établie. Les compter comme des erreurs noierait les vrais problèmes.
     */
    skippedEmpty: number;
    errors: number;
    dryRun: boolean;
  };
  results: Array<{
    line: number;
    cropSlug: string | null;
    parameterKey: string | null;
    outcome: 'CREATED' | 'UPDATED' | 'WOULD_CREATE' | 'WOULD_UPDATE' | 'SKIPPED_VALIDATED' | 'ERROR';
    id?: string;
    reason?: string;
  }>;
}

// ─── Retours de saison (rendement réellement obtenu) ───────────

/**
 * Source d'un rendement déclaré.
 *
 * `satellite`, `derived` et `estimated` sont **exclus** : un retour de saison
 * est une observation de ce qui a été récolté, pas un calcul. Le backend les
 * refuse en 422.
 */
export type SeasonFeedbackSource = 'declared' | 'third_party_verified' | 'measured_lab';

export interface SeasonFeedback {
  id: string;
  organizationId: string;
  plotId: string;
  cropId: string;
  recommendationId: string | null;
  season: string;
  year: number;
  periodStart: string;
  periodEnd: string;
  /** Rendement **total** récolté, en kilogrammes. */
  actualYieldKg: number;
  areaHa: number | null;
  unit: string | null;
  observations: string | null;
  source: SeasonFeedbackSource;
  /**
   * Calculé à la lecture, jamais stocké. `null` quand la surface est inconnue :
   * on ne sait rien, ce n'est pas un rendement de zéro.
   */
  yieldPerHa: number | null;
  version: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  crop?: { id: string; slug: string; names: unknown } | null;
  plot?: { id: string; name: string } | null;
}

export interface SeasonFeedbackStatsGroup {
  key: string;
  label: string;
  feedbackCount: number;
  totalYieldKg: number;
  totalAreaHa: number;
  /** Retours sans surface : exclus de la moyenne, jamais devinés. */
  withoutArea: number;
  /** `null` quand aucune surface n'est connue. */
  yieldPerHa: number | null;
}

export interface SeasonFeedbackStats {
  groupBy: 'crop' | 'plot' | 'season' | 'year';
  groups: SeasonFeedbackStatsGroup[];
  feedbackCount: number;
  withoutAreaCount: number;
}

/**
 * Rapprochement avec la recommandation.
 *
 * **Aucun champ de verdict n'existe**, et aucun ne doit être ajouté : le score
 * mesure une adéquation, pas un rendement attendu. Un écran qui afficherait
 * « la recommandation s'est trompée » attribuerait au classement du sol des
 * effets qui viennent du climat, des ravageurs ou de la récolte.
 */
export interface SeasonFeedbackComparison {
  comparable: boolean;
  reason?: string;
  seasonFeedback: SeasonFeedback | null;
  recommendation: {
    id: string;
    periodStart: string;
    periodEnd: string;
    status: string;
    ruleSetVersion: string | null;
    cultureRank: {
      cropId: string;
      score: number | null;
      rank: number;
      eliminated: boolean;
    } | null;
    culturesClassified: number;
  } | null;
  /** Rappel obligatoire, à afficher tel quel à côté des deux valeurs. */
  scoreNote: string | null;
}

export type BlogPostStatus = 'DRAFT' | 'PUBLISHED';

export interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content?: string;
  imageUrl: string;
  authorName: string;
  publishedAt: string | null;
}

export interface BlogPost extends BlogPostSummary {
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBlogPost extends BlogPost {
  status: BlogPostStatus;
}

export interface BlogPostInput {
  slug: string;
  title: string;
  summary: string;
  imageUrl: string;
  authorName: string;
  content: string;
  status?: BlogPostStatus;
}
