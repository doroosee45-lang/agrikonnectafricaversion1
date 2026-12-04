import { API_BASE_URL } from '@/lib/config';

import { api, cleanQuery, http } from './http';
import { sessionStore } from './session';
import {
  type AdminBlogPost,
  type ImportMembresResultat,
  type AdminContactMessage,
  type ContactMessageStatus,
  type ContactSubject,
  type SiteContactPayload,
  type SiteContactReceipt,
  type BlogPost,
  type BlogPostInput,
  type BlogPostStatus,
  type BlogPostSummary,
  type AiAnalysis,

  type ApiClient,
  type ApiKeyCreated,
  type ApiKeyItem,
  type ApiUsageResult,
  type AccountExport,
  type Certification,
  type Conversation,
  type ConversationListResult,
  type ConversationSubject,
  type ConversationThreadResult,
  type Cooperative,
  type CooperativeMember,
  type CooperativeUserMembership,
  type CooperativeOverview,
  type Dispute,
  type FundingRequest,
  type ImpactReport,
  type InventoryItem,
  type InventoryMovement,
  type InvestorProfileResult,
  type Listing,
  type Membership,
  type MessageItem,
  type Offer,
  type Order,
  type OrderEvent,
  type OrganizationSummary,
  type ProgressReport,
  type Project,
  type PurchaseRequest,
  type ReputationResult,
  type Review,
  type TransportRequest,
  type Verification,
  type ContactFarmPayload,
  type Crop,
  type CropHistoryResult,
  type Farm,
  type LoginPayload,
  type LoginResult,
  type ManagementZoneComputed,
  type ManagementZoneList,
  type InsightsActivity,
  type InsightsCrops,
  type InsightsDisclosurePolicy,
  type InsightsOverview,
  type IotDevice,
  type IotDeviceList,
  type IotDeviceRecord,
  type IotDeviceRegistered,
  type IotKeyRotated,
  type IotReadingsResult,
  type MapResult,
  type NotificationChannel,
  type NotificationItem,
  type NotificationListResult,
  type NotificationPreference,
  type SeasonFeedback,
  type SeasonFeedbackComparison,
  type TenantDashboard,
  type SeasonFeedbackStats,
  type NotificationPreferencesResult,
  type MarketPrice,
  type MeResult,
  type PageQuery,
  type PermissionsResult,
  type PrecisionReportCreated,
  type PrecisionReportList,
  type PrecisionReportValidated,
  type Plot,
  type PlotDetail,
  type PriceListResult,
  type PriceSeriesResult,
  type Production,
  type ProductionCreated,
  type ProductionStats,
  type PublicFarmListItem,
  type PublicFarmPage,
  type PublicOrganization,
  type PublicUser,
  type RegisterPayload,
  type RegisterResult,
  type Session,
  type SoilAssessment,
  type SoilAssessmentList,
  type GeospatialHealth,
  type SoilDiagnosisComputed,
  type SoilDiagnosisLatest,
  type SoilDiagnosticList,
  type SoilProfileResult,
  type Suitability,
  type SuitabilityList,
  type RotationPlan,
  type RotationPlanList,
  type FarmingPlan,
  type FarmingPlanList,
  type YieldEstimate,
  type YieldEstimateList,
  type SoilStatsResult,
  type Tender,
  type TenderListResult,
  type WeatherForPlot,
  type SatelliteSettings,
  type SatelliteObservationList,
  type SatelliteAcquisition,
  type SyncCollectionsResult,
  type SyncPull,
  type SyncConflictReport,
  type SyncPushResult,
  type ProjectCreateInput,
  type RecommendationList,
  type RecommendationCreated,
  type CropRecommendation,
  type RecommendationDecision,
  type AlertList,
  type AlertStatus,
  type AlertSourceType,
  type DescribedAlert,
  type AlertFilterMeta,
  type AnomalySettings,
  type AnomalyStatus,
  type AnomalyDetectionResult,
  type AnomalyReviewResult,
  type SensorAnomaly,
  type ExportOrderList,
  type ExportOrder,
  type ExportOrderDetail,
  type ExportOrderStatus,
  type ExportDocument,
  type AgronomicRangeList,
  type AgronomicRangeMeta,
  type AgronomicRangeImportTemplate,
  type AgronomicRangeImportResult,
  type CropAgronomicRange,
  type RangeStatus,
  type RangeSourceType,
  type RangeParameterKey,
  type VerificationMineResult,
  type OrganizationDetail,
} from './types';

/**
 * Cartographie des endpoints consommés par l'application.
 *
 * Chaque chemin est recopié du routeur Express correspondant
 * (`backend/src/routes/index.js` + `modules/<module>/<module>.routes.js`). Deux
 * familles se distinguent volontairement :
 * - `public.*` → `anonymous: true`, aucune session (routes `/public/*`) ;
 * - le reste → Bearer requis ; l'UI doit gérer l'état « connexion requise ».
 */

// ─── Public (aucune authentification) ─────────────────────────

export const publicApi = {
  /** Public published articles: anonymous, no session required. */
  blogPosts: (params: PageQuery & { includeContent?: boolean } = {}) =>
    api.get<BlogPostSummary[]>('/public/blog-posts', { params: cleanQuery(params), anonymous: true }),
  blogPost: (slug: string) =>
    api.get<BlogPost>(`/public/blog-posts/${encodeURIComponent(slug)}`, { anonymous: true }),

  /** MAP-01→04 — carte par emprise, positions approximatives. */
  map: (params: { bbox?: string; countryCode?: string; province?: string; cropId?: string; locale?: string; limit?: number } = {}) =>
    api.get<MapResult>('/public/map', { params: cleanQuery(params), anonymous: true }),

  /** PUB-01 — annuaire paginé (data = items, meta = pagination). */
  farms: (params: PageQuery = {}) =>
    api.get<PublicFarmListItem[]>('/public/farms', { params: cleanQuery(params), anonymous: true }),

  farm: (slug: string) =>
    api.get<PublicFarmPage>(`/public/farms/${encodeURIComponent(slug)}`, { anonymous: true }),
  organization: (slug: string) =>
    api.get<PublicOrganization>(`/public/organizations/${encodeURIComponent(slug)}`, { anonymous: true }),

  /** PUB-06 — contact sans révéler les coordonnées. */
  contactFarm: (slug: string, payload: ContactFarmPayload) =>
    api.post<{ sent: boolean; message: string }>(
      `/public/farms/${encodeURIComponent(slug)}/contact`,
      payload,
      { anonymous: true, idempotent: true },
    ),

  /** Contact direct AgriKonnect Africa — sans compte, enregistré et transmis à l'équipe. */
  contact: (payload: SiteContactPayload) =>
    api.post<SiteContactReceipt>('/public/contact', payload, { anonymous: true }),

  /** SOIL-16 — statistiques agrégées, k-anonymat ≥ 10. */
  soilStats: (params: { countryCode?: string; parameter?: string } = {}) =>
    api.get<SoilStatsResult>('/public/soil-stats', { params: cleanQuery(params), anonymous: true }),

  /** TRC-03 — fiche publique de lot (QR). */

  /** PUB-03 — QR du profil, rendu serveur (URL à charger directement). */
  farmQrUrl: (slug: string, format: 'png' | 'svg' = 'png', size = 512) =>
    `${API_BASE_URL}/public/farms/${encodeURIComponent(slug)}/qr.${format}?size=${size}`,

  health: () =>
    api.get<{ status: string; version: string; uptime: number; timestamp: string }>('/health', {
      anonymous: true,
      skipAuthRefresh: true,
    }),
};

// ─── Auth ─────────────────────────────────────────────────────

/** Audit C-03 — conserve la preuve de second facteur renvoyée par l'API. */
function retenirPreuveMfa<T extends { data: { mfaProof?: string | null } }>(resultat: T): T {
  sessionStore.setMfaProof(resultat.data?.mfaProof);
  return resultat;
}

export const authApi = {
  login: (payload: LoginPayload) =>
    api.post<LoginResult>('/auth/login', payload, { anonymous: true, skipAuthRefresh: true, idempotent: true }),

  register: (payload: RegisterPayload) =>
    api.post<RegisterResult>('/auth/register', payload, { anonymous: true, skipAuthRefresh: true, idempotent: true }),

  /** AUTH-05 — refresh rotatif : les deux jetons changent à chaque appel. */
  refresh: (refreshToken: string) =>
    api.post<{ session: Session }>('/auth/refresh', { refreshToken }, { anonymous: true, skipAuthRefresh: true }),

  logout: () => api.post<{ success: true }>('/auth/logout', {}, { idempotent: true }),

  /** PROF-01 — renvoie `{ user, completeness, counts, activeOrganizationId }`. */
  me: () => api.get<MeResult>('/me'),
  updateMe: (payload: Record<string, unknown>) => api.patch<{ user: PublicUser }>('/me', payload),
  permissions: () => api.get<PermissionsResult>('/me/permissions'),
  /** Audit H-04 : mot de passe actuel requis ; `mfaCode` si la double authentification est active. */
  changePassword: (payload: { currentPassword: string; newPassword: string; mfaCode?: string }) =>
    api.post<{ updated: true }>('/me/password', payload, { idempotent: true }),
  exportData: () => api.get<AccountExport>('/me/export'),
  deleteAccount: () => api.delete<void>('/me'),

  forgotPassword: (identifier: string) =>
    api.post<{ sent: boolean }>('/auth/forgot-password', { identifier }, { anonymous: true, skipAuthRefresh: true }),
  resetPassword: (payload: { token: string; password: string }) =>
    api.post<{ reset: boolean }>('/auth/reset-password', payload, { anonymous: true, skipAuthRefresh: true }),
  resendVerification: (email: string) =>
    api.post<{ sent: boolean }>('/auth/resend-verification', { email }, { skipAuthRefresh: true }),
  /**
   * Vérification de l'adresse e-mail par le jeton reçu.
   *
   * `anonymous` : l'utilisateur n'est pas encore vérifié, et le jeton **est** la
   * preuve — exiger une session ici rendrait la vérification impossible depuis
   * le lien reçu par e-mail.
   */
  verifyEmail: (tokenHash: string) =>
    api.post<{ verified: boolean }>('/auth/verify-email', { tokenHash }, { anonymous: true, skipAuthRefresh: true }),

  // V4 NFR-01 — double authentification TOTP
  mfaStatus: () => api.get<{ enabled: boolean; method: string | null }>('/auth/mfa/status'),
  /**
   * `qrDataUri` est généré côté serveur : il permet d'ajouter le compte à une
   * application d'authentification **sans afficher le secret en clair**.
   */
  mfaSetup: () =>
    api.post<{
      mfaId: string;
      method: string;
      secret: string;
      otpauthUrl: string;
      qrDataUri: string;
      digits: number;
      period: number;
    }>('/auth/mfa/setup', {}, { idempotent: true }),
  mfaConfirm: (code: string) =>
    api.post<{
      mfaEnabled: true;
      /**
       * **Affichés une seule fois.** Jamais stockés en clair côté serveur
       * (seuls leurs empreintes le sont) : une fois cet écran quitté, aucune
       * voie de récupération n'existe. D'où le bloc dédié et l'acquittement.
       */
      backupCodes: string[];
      warning: string;
      /** Audit C-03 — preuve de second facteur pour la session courante. */
      mfaProof?: string | null;
    }>('/auth/mfa/confirm', { code }).then(retenirPreuveMfa),
  /**
   * Validation ponctuelle d'un code (point de contrôle NFR-01 réutilisé par les
   * opérations sensibles). Distinct de `mfaConfirm`, qui active la 2FA.
   * Audit C-03 : délivre aussi la preuve de second facteur de la session.
   */
  mfaVerify: (code: string) =>
    api
      .post<{ verified: true; remaining?: number; mfaProof?: string | null }>('/auth/mfa/verify', { code })
      .then(retenirPreuveMfa),
  mfaDisable: (code: string) => api.post<{ disabled: true }>('/auth/mfa/disable', { code }),

  // Téléphone / OTP
  sendOtp: (payload: { channel: 'SMS' | 'WHATSAPP' }) =>
    api.post<{ sent: boolean; expiresInMinutes: number }>('/auth/send-otp', payload, { idempotent: true }),
  verifyPhone: (payload: { code: string }) =>
    api.post<{ verified: boolean }>('/auth/verify-phone', payload, { idempotent: true }),
  syncProfile: () => api.post<{ synced: true }>('/auth/sync-profile'),
};

// ─── Référentiels ─────────────────────────────────────────────

export const referenceApi = {
  crops: (params: { search?: string; category?: string } = {}) =>
    api.get<Crop[]>('/crops', { params: cleanQuery(params) }),
  crop: (id: string) => api.get<Crop>(`/crops/${id}`),
  countries: () =>
    api.get<Array<{ code: string; name: string; currencies: string[]; defaultCurrency: string; locales: string[]; timezone: string; status: string }>>(
      '/countries',
    ),
  country: (code: string) => api.get<{ code: string; name: string; defaultCurrency: string }>(`/countries/${code.toUpperCase()}`),
  fxRates: () => api.get<Record<string, number>>('/countries/fx-rates'),
};

export const cropApi = {
  create: (payload: Record<string, unknown>) => api.post<Crop>('/crops', payload, { idempotent: true }),
  update: (id: string, payload: Record<string, unknown>) => api.patch<Crop>(`/crops/${id}`, payload),
};

// ─── V1 FARM — exploitations, parcelles, productions ──────────

export const farmApi = {
  list: (params: PageQuery = {}) => api.get<Farm[]>('/farms', { params: cleanQuery(params) }),
  create: (payload: Record<string, unknown>) => api.post<Farm>('/farms', payload, { idempotent: true }),
  get: (id: string) => api.get<Farm>(`/farms/${id}`),
  update: (id: string, payload: Record<string, unknown>) => api.patch<Farm>(`/farms/${id}`, payload),
  publish: (id: string) => api.patch<Farm>(`/farms/${id}/publish`, {}),
  remove: (id: string) => api.delete<{ deleted: true }>(`/farms/${id}`),
};

export const plotApi = {
  list: (params: PageQuery & { farmId?: string } = {}) =>
    api.get<Plot[]>('/plots', { params: cleanQuery(params) }),
  create: (payload: Record<string, unknown>) => api.post<Plot>('/plots', payload, { idempotent: true }),
  /** GET /plots/:id — parcelle + exploitation, culture courante, historique, médias, analyses. */
  get: (id: string) => api.get<PlotDetail>(`/plots/${id}`),
  update: (id: string, payload: Record<string, unknown>) => api.patch<Plot>(`/plots/${id}`, payload),
  remove: (id: string) => api.delete<{ deleted: true }>(`/plots/${id}`),
  /** GET /plots/:id/crop-history → { items, timeline } (frise SOIL-03). */
  cropHistory: (id: string) => api.get<CropHistoryResult>(`/plots/${id}/crop-history`),
  addCropHistory: (id: string, payload: Record<string, unknown>) =>
    api.post<Record<string, unknown>>(`/plots/${id}/crop-history`, payload, { idempotent: true }),
};

export const productionApi = {
  list: (params: PageQuery & { farmId?: string; plotId?: string; cropId?: string; season?: string; from?: string; to?: string } = {}) =>
    api.get<Production[]>('/productions', { params: cleanQuery(params) }),
  /** GET /productions/stats — groupBy : crop | plot | month | year. */
  stats: (params: { groupBy?: 'crop' | 'plot' | 'month' | 'year'; farmId?: string; season?: string; from?: string; to?: string } = {}) =>
    api.get<ProductionStats>('/productions/stats', { params: cleanQuery(params) }),
  /** POST /productions — PROD-01/PROD-02, retourne la conversion d'unité. */
  create: (payload: Record<string, unknown>) => api.post<ProductionCreated>('/productions', payload, { idempotent: true }),
  get: (id: string) => api.get<Production>(`/productions/${id}`),
  update: (id: string, payload: Record<string, unknown>) => api.patch<Production>(`/productions/${id}`, payload),
  remove: (id: string) => api.delete<{ deleted: true }>(`/productions/${id}`),
};

// ─── Sol & géospatial ─────────────────────────────────────────

export const soilApi = {
  /** GET /plots/:id/soil-assessments → { items, displayRules, emptyMessage }. */
  assessments: (plotId: string) => api.get<SoilAssessmentList>(`/plots/${plotId}/soil-assessments`),
  /** GET /plots/:id/soil-profile → profil fusionné + paramètres manquants. */
  profile: (plotId: string) => api.get<SoilProfileResult>(`/plots/${plotId}/soil-profile`),
  createAssessment: (plotId: string, payload: Record<string, unknown>) =>
    api.post<SoilAssessment>(`/plots/${plotId}/soil-assessments`, payload, { idempotent: true }),
  updateAssessment: (plotId: string, assessmentId: string, payload: Record<string, unknown>) =>
    api.patch<SoilAssessment>(`/plots/${plotId}/soil-assessments/${assessmentId}`, payload),
  removeAssessment: (plotId: string, assessmentId: string) =>
    api.delete<{ deleted: true }>(`/plots/${plotId}/soil-assessments/${assessmentId}`),
};

// ─── V2 MARKET ────────────────────────────────────────────────

// ─── V3 INTELLIGENCE ──────────────────────────────────────────

// ─── V4 INVEST ────────────────────────────────────────────────

// ─── V5 — insights & tableau de bord ──────────────────────────

export const dashboardApi = {
  farmer: (organizationId?: string) =>
    api.get<TenantDashboard>('/dashboard', {
      headers: organizationId ? { 'X-Organization-Id': organizationId } : undefined,
    }),
};

// ─── Messaging & notifications ────────────────────────────────

export const messagingApi = {
  contacts: () => api.get<{ items: { id: string; name: string; type: string; countryCode: string; avatarUrl?: string | null }[] }>('/messaging/contacts'),
  createGroup: (payload: { name: string; description?: string; participantOrgIds: string[] }) =>
    api.post<{ id: string }>('/messaging/groups', payload),
  addMember: (conversationId: string, organizationId: string) =>
    api.post('/messaging/conversations/' + conversationId + '/members', { organizationId }),
  removeMember: (conversationId: string, organizationId: string) =>
    api.delete('/messaging/conversations/' + conversationId + '/members/' + organizationId),
  callsHistory: () => api.get<{ items: Array<{ id: string; status: string; startedAt: string; endedAt?: string | null; conversationId: string; initiator?: { firstName?: string; lastName?: string } }> }>('/calls'),
  start: (payload: { subjectType: string; subjectId: string; participantOrgIds: string[]; firstMessage?: string }) =>
    api.post<{ id: string }>('/messaging/conversations', payload),
  /** GET /messaging/conversations → { items, total, page, limit, totalUnread }. */
  conversations: (params: { page?: number; limit?: number } = {}) =>
    api.get<ConversationListResult>('/messaging/conversations', { params: cleanQuery(params) }),
  /** MSG-01 — une conversation est toujours rattachée à un objet métier. */
  createConversation: (payload: {
    subjectType: ConversationSubject;
    subjectId: string;
    participantOrgIds: string[];
    firstMessage?: string;
  }) => api.post<Conversation>('/messaging/conversations', payload, { idempotent: true }),
  /** Fil paginé par curseur : `before` = ISO du plus ancien message reçu. */
  messages: (conversationId: string, params: { limit?: number; before?: string } = {}) =>
    api.get<ConversationThreadResult>(`/messaging/conversations/${conversationId}/messages`, {
      params: cleanQuery(params),
    }),
  send: (conversationId: string, payload: { body: string; attachments?: string[] }) =>
    api.post<MessageItem>(`/messaging/conversations/${conversationId}/messages`, payload, { idempotent: true }),
  archive: (conversationId: string) =>
    api.post<Conversation>(`/messaging/conversations/${conversationId}/archive`, {}, { idempotent: true }),
  /** Modération : blocage d'une conversation abusive. */
  block: (conversationId: string, payload: { reason: string }) =>
    api.post<Conversation>(`/messaging/conversations/${conversationId}/block`, payload, { idempotent: true }),
  /**
   * P02-MOD-02 / W-01 — motif normalisé (R-3) et précision facultative.
   * Un doublon renvoie le signalement existant (`replayed: true`) : c'est un succès (W-06).
   */
  reportMessage: (messageId: string, payload: { reason: string; details?: string }) =>
    api.post<SignalementMessageResultat>(`/messaging/messages/${messageId}/report`, payload, { idempotent: true }),
};

// ─── P-02 : blocage individuel (DN-4.1, DN-4.2) ───────────────

export interface BlocageItem {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  blockedAt: string;
}

export interface SignalementMessageResultat {
  reported: true;
  reportId: string;
  messageId: string;
  conversationId: string;
  replayed: boolean;
}

/**
 * Client DÉDIÉ au blocage individuel (distinct de `messagingApi.block`, qui est
 * le blocage global de modération d'une conversation, QC-17).
 */
export const blocksApi = {
  /** Liste personnelle : jamais d'en-tête d'organisation (ARB-01). */
  list: (params: { page?: number; limit?: number } = {}) =>
    api.get<{ items: BlocageItem[] }>('/messaging/blocks', { params: cleanQuery(params), sansOrganisation: true }),
  block: (userId: string) =>
    api.post<{ userId: string; blocked: true; replayed: boolean }>('/messaging/blocks', { userId }, { idempotent: true }),
  unblock: (userId: string) =>
    api.delete<{ userId: string; blocked: false; replayed: boolean }>(`/messaging/blocks/${userId}`),
};

// ─── P-02 : signalements et modération (DN-4.7, DN-4.8) ───────

export type StatutSignalement = 'OPEN' | 'REVIEWING' | 'ESCALATED' | 'RESOLVED' | 'REJECTED';

export interface MonSignalement {
  id: string;
  subjectType: string;
  subjectId: string;
  reason: string;
  status: StatutSignalement;
  createdAt: string;
  updatedAt: string;
}

export interface SignalementModeration extends MonSignalement {
  reporterId: string;
  details: string | null;
  moderatorId: string | null;
  decision: string | null;
  decidedAt: string | null;
  evidence?: {
    messageId: string;
    conversationId: string;
    senderId: string;
    senderOrgId: string;
    body: string;
    attachments: string[];
    sentAt: string;
    capturedAt: string;
  } | null;
  justifications?: Array<{ from: string | null; to: string | null; justification: string; actorId: string | null; at: string }>;
}

export interface ContexteSignalement {
  reportId: string;
  messageId: string;
  conversationId: string | null;
  messages: Array<{ id: string; senderId: string; senderOrgId: string; body: string; attachments: string[]; createdAt: string }>;
}

export const reportsApi = {
  /** DN-4.8 — « Mes signalements » (authentification seule, DN-10). */
  mine: (params: { page?: number; limit?: number } = {}) =>
    api.get<MonSignalement[]>('/reports/me', { params: cleanQuery(params), sansOrganisation: true }),
};

export const moderationApi = {
  queue: (params: { status?: StatutSignalement; subjectType?: string; page?: number; limit?: number } = {}) =>
    api.get<SignalementModeration[]>('/admin/reports', { params: cleanQuery(params) }),
  /** Détail avec preuve : consultation auditée `evidence.view`. */
  detail: (id: string) => api.get<SignalementModeration>(`/admin/reports/${id}`),
  /** Contexte À LA DEMANDE : audité `report.context.view` (jamais chargé automatiquement). */
  context: (id: string) => api.get<ContexteSignalement>(`/admin/reports/${id}/context`),
  review: (id: string, payload: { status: Exclude<StatutSignalement, 'OPEN'>; decision?: string; justification?: string }) =>
    api.patch<SignalementModeration>(`/admin/reports/${id}`, payload),
};

// ─── Consentement SMS ──────────────────────────────────────────

/**
 * Consentement aux alertes par SMS.
 *
 * Le canal SMS est le canal d'alerte primaire en RDC, mais il est à sens
 * unique : répondre à un SMS n'a aucun effet. Donner et retirer l'accord ne
 * peut donc se faire que dans l'application.
 */
// ─── Retours de saison ─────────────────────────────────────────


export const notificationApi = {
  /** GET /notifications → { items, unreadCount } (canal IN_APP uniquement). */
  list: (params: { unread?: boolean; page?: number; limit?: number } = {}) =>
    api.get<NotificationListResult>('/notifications', { params: cleanQuery(params) }),
  readAll: () => api.post<{ updated: number }>('/notifications/read-all', {}, { idempotent: true }),
  read: (id: string) => api.post<NotificationItem>(`/notifications/${id}/read`, {}, { idempotent: true }),
  /** NOTIF-03 — préférences par type × canal. */
  preferences: () => api.get<NotificationPreferencesResult>('/notifications/preferences'),
  setPreferences: (preferences: Array<{ type: string; channel: NotificationChannel; enabled: boolean }>) =>
    api.put<{ preferences: NotificationPreference[] }>('/notifications/preferences', { preferences }),
};

// ─── Capteurs (IoT) ────────────────────────────────────────────

// ─── Organisations & coopératives ─────────────────────────────

export const organizationApi = {
  /** GET /organizations — organisations de l'utilisateur courant (projection `shape()`). */
  list: (params: PageQuery & { type?: string } = {}) =>
    api.get<OrganizationDetail[]>('/organizations', { params: cleanQuery(params) }),
  create: (payload: Record<string, unknown>) => api.post<OrganizationDetail>('/organizations', payload, { idempotent: true }),
  /** GET /organizations/:id — profil de l'organisation, avec les rôles de l'utilisateur courant. */
  get: (id: string) => api.get<OrganizationDetail>(`/organizations/${id}`),
  update: (id: string, payload: Record<string, unknown>) => api.patch<OrganizationDetail>(`/organizations/${id}`, payload),
};

export const cooperativeApi = {
  /** Coopérative de l'organisation active. */
  current: () => api.get<Cooperative>('/cooperatives/current'),
  /** Adhésions coopératives de l'utilisateur authentifié, sans accès aux autres membres. */
  membershipsForCurrentUser: () => api.get<CooperativeUserMembership[]>('/cooperatives/memberships/me'),
  updateCurrent: (payload: Record<string, unknown>) => api.patch<Cooperative>('/cooperatives/current', payload),
  members: (id: string, params: PageQuery & { status?: string; search?: string } = {}) =>
    api.get<CooperativeMember[]>(`/cooperatives/${id}/members`, { params: cleanQuery(params) }),
  addMember: (id: string, payload: Record<string, unknown>) =>
    api.post<CooperativeMember>(`/cooperatives/${id}/members`, payload, { idempotent: true }),
  /** Audit M-H1 — contrat exact : `{ csv, dryRun }` → `{ summary, results }`. */
  importMembers: (id: string, payload: { csv: string; dryRun: boolean }) =>
    api.post<ImportMembresResultat>(`/cooperatives/${id}/members/import`, payload, { idempotent: true }),
  updateMember: (id: string, memberId: string, payload: Record<string, unknown>) =>
    api.patch<CooperativeMember>(`/cooperatives/${id}/members/${memberId}`, payload),
  overview: (id: string) => api.get<CooperativeOverview>(`/cooperatives/${id}/overview`),
};

// ─── Vérification & certifications ────────────────────────────

export const verificationApi = {
  /** Demande de vérification d'un sujet (exploitation, parcelle, certification…). */
  request: (payload: Record<string, unknown>) => api.post<Verification>('/verifications', payload, { idempotent: true }),
  /**
   * GET /verifications/me — demandes de l'organisation active **et** la liste des
   * critères cochés. VER-05 : des critères, jamais un score opaque.
   */
  mine: () => api.get<VerificationMineResult>('/verifications/me'),
  /**
   * Queue administrateur / vérificateur, paginée. Sans `status`, le backend filtre sur PENDING.
   * Contrat `paginated()` : le TABLEAU est `data` ; la pagination est dans `meta` (ApiMeta).
   */
  adminQueue: (params: { status?: string; level?: string; page?: number; limit?: number } = {}) =>
    api.get<Verification[]>('/admin/verifications', { params: cleanQuery(params) }),
  decide: (id: string, payload: Record<string, unknown>) =>
    api.patch<Verification>(`/admin/verifications/${id}`, payload),
};

// ─── IA (AI-01 → AI-10) ───────────────────────────────────────

// ─── Développeurs : clients API, clés, usage ──────────────────

// ─── Invest (V4) : projets, data room, financement, reporting ─

// ─── Transport ────────────────────────────────────────────────

// ─── Administration ───────────────────────────────────────────

export const adminApi = {
  /** Editing endpoints; the server enforces admin.content. */
  blogPosts: (params: PageQuery & { status?: BlogPostStatus } = {}) =>
    api.get<AdminBlogPost[]>('/admin/blog-posts', { params: cleanQuery(params) }),
  createBlogPost: (payload: BlogPostInput) =>
    api.post<AdminBlogPost>('/admin/blog-posts', payload),
  updateBlogPost: (id: string, payload: Partial<BlogPostInput>) =>
    api.patch<AdminBlogPost>(`/admin/blog-posts/${encodeURIComponent(id)}`, payload),
  deleteBlogPost: (id: string) =>
    api.delete<{ id: string }>(`/admin/blog-posts/${encodeURIComponent(id)}`),

  /** Contact direct — messages reçus ; le serveur exige `admin.contact` (SUPER_ADMIN, ADMIN). */
  contactMessages: (params: PageQuery & { status?: ContactMessageStatus; subject?: ContactSubject } = {}) =>
    api.get<AdminContactMessage[]>('/admin/contact-messages', { params: cleanQuery(params) }),
  updateContactMessage: (id: string, status: ContactMessageStatus) =>
    api.patch<AdminContactMessage>(`/admin/contact-messages/${encodeURIComponent(id)}`, { status }),

  /** M1 — KPIs du tableau de bord (filtres pays/période, RG-M1-1). */
  dashboard: (params: { country?: string; from?: string; to?: string } = {}) =>
    api.get<Record<string, unknown>>('/admin/dashboard', { params: cleanQuery(params) }),
  /** M1 — export CSV de la vue (RG-M1-4 : audit côté serveur). */
  dashboardExport: (params: { country?: string; from?: string; to?: string } = {}) =>
    api.get<{ csv: string; filename: string; generatedAt: string }>('/admin/dashboard/export', {
      params: cleanQuery(params),
    }),
  /**
   * M2 U-M2-1 — liste paginée et filtrée : terme `q`, rôle, statut, pays,
   * MFA, vérifications e-mail/téléphone, période.
   */
  users: (
    params: PageQuery & {
      q?: string;
      status?: string;
      role?: string;
      country?: string;
      mfa?: string;
      emailVerified?: string;
      phoneVerified?: string;
      createdFrom?: string;
      createdTo?: string;
    } = {},
  ) => api.get<Array<Record<string, unknown>>>('/admin/users', { params: cleanQuery(params) }),
  /** M2 U-M2-2 — fiche complète (profil, rôles, sécurité, activité). */
  user: (id: string) => api.get<Record<string, unknown>>(`/admin/users/${id}`),
  /** M2 U-M2-4 — suspendre / réactiver (motif requis, RG-M2-2 audité). */
  setUserStatus: (id: string, payload: { status: string; reason: string }) =>
    api.patch<Record<string, unknown>>(`/admin/users/${id}/status`, payload),
  /** M2 U-M2-4 — déverrouiller après blocage anti brute-force. */
  unlockUser: (id: string, payload: { reason?: string }) =>
    api.post<Record<string, unknown>>(`/admin/users/${id}/unlock`, payload),
  /** M2 U-M2-4 — révoquer toutes les sessions du compte. */
  forceLogout: (id: string, payload: { reason?: string }) =>
    api.post<Record<string, unknown>>(`/admin/users/${id}/force-logout`, payload),
  /** M2 U-M2-4 — marquer e-mail / téléphone vérifié (motif requis). */
  verifyUserEmail: (id: string, payload: { reason: string }) =>
    api.post<Record<string, unknown>>(`/admin/users/${id}/verify-email`, payload),
  verifyUserPhone: (id: string, payload: { reason: string }) =>
    api.post<Record<string, unknown>>(`/admin/users/${id}/verify-phone`, payload),
  /** M2 U-M2-6 — rôles de gouvernance + matrice de permissions effective. */
  roles: () => api.get<Record<string, unknown>>('/admin/roles'),
  /** M2 U-M2-3 (palier 2) — attribution de rôle (MFA exigée, RG-G1/G3). */
  grantRole: (
    id: string,
    payload: { role: string; organizationId?: string; mfaCode: string; password?: string; reason: string },
  ) => api.post<Record<string, unknown>>(`/admin/users/${id}/roles`, payload),
  /** M2 U-M2-3 (palier 2) — révocation (RG-G2 : dernier super admin protégé). */
  revokeRole: (id: string, role: string) => api.delete<Record<string, unknown>>(`/admin/users/${id}/roles/${role}`),
  /** M2 U-M2-5 (palier 2) — suppression logique (RG-G5, audité). */
  deleteUser: (id: string, payload: { reason?: string }) =>
    api.delete<Record<string, unknown>>(`/admin/users/${id}`, { data: payload }),
  /** M2 U-M2-5 (palier 2) — export de portabilité (audité, sans secret). */
  exportUser: (id: string) => api.get<Record<string, unknown>>(`/admin/users/${id}/export`),
  /** M6 U-M6-1 — recherche avancée du journal (acteur, action, ressource, date, gravité). */
  audit: (
    params: {
      limit?: number;
      action?: string;
      actor?: string;
      actorId?: string;
      resource?: string;
      from?: string;
      to?: string;
      severity?: string;
    } = {},
  ) => api.get<Array<Record<string, unknown>>>('/admin/audit', { params: cleanQuery(params) }),
  /** M6 U-M6-1 — export CSV/JSON du journal (audité côté serveur, RG-S2). */
  auditExport: async (
    params: { format?: 'csv' | 'json'; limit?: number; action?: string; actor?: string; actorId?: string; resource?: string; from?: string; to?: string; severity?: string } = {},
  ) => {
    const response = await http.get<unknown>('/admin/audit/export', {
      params: cleanQuery(params),
      responseType: 'text',
      transformResponse: [(data: unknown) => data],
    });
    const disposition = String(response.headers['content-disposition'] ?? '');
    const brut = disposition.split('filename=')[1] ?? '';
    const filename = brut.split(String.fromCharCode(34)).join('').trim() || `audit.${params.format ?? 'csv'}`;
    return { content: String(response.data ?? ''), filename };
  },
  /** M5 U-M5-2 — console des jobs : état, cadence, derniers passages. */
  jobs: () => api.get<Array<Record<string, unknown>>>('/admin/jobs'),
  /** M5 U-M5-2 / RG-M5-2 — exécution manuelle (audité `admin.job.run`, verrou anti double-exécution). */
  runJob: (name: string, payload: { reason?: string } = {}) =>
    api.post<Record<string, unknown>>(`/admin/jobs/${name}/run`, payload, { idempotent: true }),
  /** M5 U-M5-2 — pause/reprise : palier 2 (SUPER_ADMIN + MFA). */
  pauseJob: (name: string) => api.post<Record<string, unknown>>(`/admin/jobs/${name}/pause`, {}, { idempotent: true }),
  resumeJob: (name: string) => api.post<Record<string, unknown>>(`/admin/jobs/${name}/resume`, {}, { idempotent: true }),
  /** M5 U-M5-1 — services externes, réévalués à chaque appel (RG-M5-1). */
  monitoringServices: () => api.get<Record<string, unknown>>('/admin/monitoring/services'),
  /** M5 U-M5-3/U-M5-4 — santé technique et alertes de supervision. */
  monitoringHealth: () => api.get<Record<string, unknown>>('/admin/monitoring/health'),
  /** M6 U-M6-2 — vue sécurité consolidée (connexions, verrous, MFA, clés, sessions). */
  securityOverview: () => api.get<Record<string, unknown>>('/admin/security/overview'),
  /** M6 U-M6-3 — politique de sécurité : palier 2 (SUPER_ADMIN + MFA). */
  securityPolicy: () => api.get<Record<string, unknown>>('/admin/security/policy'),
  updateSecurityPolicy: (payload: { values: Record<string, unknown>; reason?: string }) =>
    api.put<Record<string, unknown>>('/admin/security/policy', payload),
  /** M4 U-M4-2 — file de modération unifiée (listings, avis, vérifications). */
  operationsList: (entity: string, params: { limit?: number; page?: number; status?: string } = {}) =>
    api.get<Array<Record<string, unknown>>>(`/admin/operations/${entity}`, { params: cleanQuery(params) }),
  /** M4 U-M4-2 — fiche détail d'un élément à modérer. */
  operationsDetail: (entity: string, id: string) =>
    api.get<Record<string, unknown>>(`/admin/operations/${entity}/${id}`),
  /** M4 U-M4-2 / RG-M4-1 — décision motivée, déléguée aux services métier. */
  moderateOperation: (entity: string, id: string, payload: { decision: 'approve' | 'reject' | 'suspend'; reason: string }) =>
    api.post<Record<string, unknown>>(`/admin/operations/${entity}/${id}/moderate`, payload),
  /** M7 U-M7-1 — annonce interne ciblée (rôle et/ou pays). */
  broadcastAnnouncement: (payload: { title: string; body: string; role?: string; country?: string; channels?: string[] }) =>
    api.post<Record<string, unknown>>('/admin/notifications/broadcast', payload),
  /** M7 U-M7-1 — historique d'envois et taux de délivrance SMS. */
  notificationsHistory: (params: { limit?: number } = {}) =>
    api.get<Record<string, unknown>>('/admin/notifications/history', { params: cleanQuery(params) }),
  settings: () => api.get<Record<string, unknown>>('/admin/settings'),
  updateSettings: (payload: Record<string, unknown>) => api.put<Record<string, unknown>>('/admin/settings', payload),
  /**
   * Audit WM-M3 — export CSV des exploitations, TÉLÉCHARGÉ avec la session
   * (en-tête Authorization) : ouvrir l'URL dans un onglet ou un navigateur
   * externe n'envoie pas le jeton → 401 systématique.
   */
  exportFarmsCsv: () =>
    http.get<string>('/admin/export/farms', { responseType: 'text', transformResponse: (corps) => corps }).then((reponse) => reponse.data),
};

// ─── Médias (URL signées, TTL 300 s) ──────────────────────────

export const mediaApi = {
  /** Deux temps : URL signée d'upload, puis confirmation après dépôt. */
  uploadUrl: (payload: { filename: string; mimeType: string; size: number; kind?: string }) =>
    api.post<{ mediaId: string; uploadUrl: string; expiresAt: string }>('/media/upload-url', payload, {
      idempotent: true,
    }),
  confirm: (id: string) => api.post<{ id: string; url: string }>(`/media/${id}/confirm`, {}, { idempotent: true }),
  list: (params: { kind?: string; limit?: number } = {}) =>
    api.get<Array<{ id: string; url: string; kind: string; caption: string | null }>>('/media', {
      params: cleanQuery(params),
    }),
};

// ─── Satellite ────────────────────────────────────────────────

// ─── Synchronisation hors-ligne ───────────────────────────────

// ─── Moteur de recommandation ─────────────────────────────────

// ─── Alertes de seuil ─────────────────────────────────────────

// ─── Anomalies de mesure ──────────────────────────────────────

// ─── Dossiers d'export ────────────────────────────────────────

// ─── Référentiel agronomique ──────────────────────────────────

