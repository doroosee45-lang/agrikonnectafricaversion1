import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { AuthGate, ErrorState, LoadingState } from '@/components/ui';
import {
  HorizonAreaChartCard,
  HorizonDonutCard,
  HorizonOverviewCard,
  HorizonQuadMetricsCard,
  HorizonShell,
  HorizonTrackListCard,
  buildMonthlySeries,
  formatHorizonTimestamp,
} from '@/design-system';
import type { HorizonTrackItem } from '@/design-system';
import { useI18n } from '@/i18n';
import { formatAreaHa, formatNumber } from '@/lib/format';
import {
  dashboardApi,
  messagingApi,
  notificationApi,
  queryKeys,
  verificationApi,
} from '@/services';
import { useAuthStore } from '@/store/auth';

/** Tuile de `GET /dashboard` : objet traçable `{ value, unit, source }` (dashboard.service.js). */
type Tuile = number | { value?: unknown } | null | undefined;

interface DashboardSummary {
  tiles?: {
    totalAreaHa?: Tuile;
    plots?: Tuile;
    activeCrops?: Tuile;
    productionKg?: Tuile;
    profileCompleteness?: { done: number; total: number };
  };
  onboarding?: Array<{ key: string; label?: string; done: boolean }>;
}

/** Valeur numérique d'une tuile (même règle que `tileNumber` du tableau de bord producteur). */
function valeurTuile(tuile: Tuile): number {
  const brute = typeof tuile === 'object' && tuile !== null ? tuile.value : tuile;
  return typeof brute === 'number' && Number.isFinite(brute) ? brute : 0;
}

/** Espace Compte & Activite (/app) — Design Horizon 100 % API reelle (sans JSON.stringify brut). */
export default function AppDashboard() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const permissions = useAuthStore((state) => state.permissions);
  // Complétude de `/me` : critères adaptés au rôle (un acheteur n'a pas d'exploitation
  // à créer). Celle de `GET /dashboard` impose exploitation, parcelle et production à
  // tous : un acheteur ou un transporteur restait bloqué à 3/7. Même source que la
  // barre latérale et le profil.
  const completudeCompte = useAuthStore((state) => state.completeness);
  const peut = (permission: string) => permissions.includes('*') || permissions.includes(permission);

  const dashboard = useQuery({
    queryKey: queryKeys.dashboard.farmer,
    queryFn: () => dashboardApi.farmer().then((r) => r.data as DashboardSummary),
    enabled: isAuthenticated,
    retry: false,
  });

  const conversationsQuery = useQuery({
    queryKey: ['app', 'horizon', 'conversations'],
    queryFn: () => messagingApi.conversations({ limit: 15 }).then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });

  const notificationsQuery = useQuery({
    queryKey: ['app', 'horizon', 'notifications'],
    queryFn: () => notificationApi.list({ limit: 15 }).then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });

  const verificationsQuery = useQuery({
    queryKey: ['app', 'horizon', 'verifications-me'],
    queryFn: () => verificationApi.mine().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });

  const tuiles = dashboard.data?.tiles ?? {};
  const tiles = {
    totalAreaHa: valeurTuile(tuiles.totalAreaHa),
    plots: valeurTuile(tuiles.plots),
    activeCrops: valeurTuile(tuiles.activeCrops),
  };
  const convItems = conversationsQuery.data?.items ?? [];
  const unreadMessages = conversationsQuery.data?.totalUnread ?? 0;
  const unreadNotifs = notificationsQuery.data?.unreadCount ?? 0;
  const notifItems = notificationsQuery.data?.items ?? [];
  const completeness = completudeCompte ?? tuiles.profileCompleteness;
  const verifCount = verificationsQuery.data?.items?.length ?? 0;

  const activitySeries = useMemo(
    () =>
      buildMonthlySeries<{ createdAt: string }>(notifItems, (item) => item.createdAt),
    [notifItems],
  );

  const trackItems: HorizonTrackItem[] = useMemo(() => {
    return convItems.slice(0, 4).map((c) => {
      const subject = c.subjectType ?? 'DISCUSSION';
      return {
        id: c.id,
        code: `${subject.slice(0, 5)}-${c.id.slice(0, 4).toUpperCase()}`,
        subtitle: t('ui.nonLuS', { unread: c.unread }),
        statusLabel: c.unread > 0 ? t('ui.nouveau') : t('ui.suivi'),
        tone: c.unread > 0 ? 'amber' : 'green',
        leftCode: subject,
        leftLabel: t('ui.objet'),
        rightCode: t('ui.trackCodeFeed'),
        rightLabel: t('ui.messagerie'),
        progressPct: c.unread > 0 ? 50 : 100,
        icon: 'users',
        href: `/app/messages/${c.id}`,
      };
    });
  }, [convItems, locale, t]);

  const doneCriteria = completeness?.done ?? 0;
  const totalCriteria = completeness?.total ?? 4;

  return (
    <AuthGate
      isAuthenticated={isAuthenticated}
      title={t('ui.monEspaceAgrikonnect')}
      description={t('ui.vueDEnsembleDeVosCommandes')}
      icon="📊"
    >
      <HorizonShell>
        {dashboard.isLoading && conversationsQuery.isLoading ? (
          <LoadingState count={3} height={150} />
        ) : dashboard.isError && conversationsQuery.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} showRequestId />
        ) : (
          <>
            <HorizonOverviewCard
              title={t('ui.vueDEnsembleDeVotreCompte')}
              updatedLabel={formatHorizonTimestamp(undefined, locale)}
              headerRight={
                <Link
                  to="/app/profile"
                  className="rounded-lg bg-marque-clair px-2.5 py-1 text-xs font-semibold text-marque"
                  style={{ textDecoration: 'none' }}
                >{t('ui.monProfilSecurite')}</Link>
              }
              items={[
                {
                  id: 'completude',
                  label: t('ui.completudeVerification'),
                  value: `${doneCriteria}/${totalCriteria}`,
                  subtitle: t('ui.monProfil'),
                  badgeText: totalCriteria > 0 ? `${Math.round((doneCriteria / totalCriteria) * 100)}%` : '0%',
                  badgeSubtext: t('ui.completude'),
                  tone: doneCriteria >= totalCriteria ? 'green' : 'amber',
                  icon: 'shield',
                  href: '/app/profile',
                },
                {
                  id: 'messages',
                  label: t('ui.conversationsMetier'),
                  value: formatNumber(convItems.length, locale),
                  subtitle: t('ui.messageSNonLuS', { unreadMessages: formatNumber(unreadMessages, locale) }),
                  badgeText: unreadMessages > 0 ? t('ui.nouv', { unreadMessages }) : t('ui.aJour'),
                  badgeSubtext: t('ui.kpiSubMessaging'),
                  tone: unreadMessages > 0 ? 'amber' : 'blue',
                  icon: 'users',
                  href: '/app/messages',
                },
                {
                  id: 'notifs',
                  label: t('ui.notificationsSysteme'),
                  value: formatNumber(unreadNotifs, locale),
                  unit: t('ui.unreadUnit'),
                  subtitle: t('ui.evenementSRecents', { length: formatNumber(notifItems.length, locale) }),
                  badgeText: unreadNotifs > 0 ? t('ui.aLire') : t('ui.nothingToReport'),
                  badgeSubtext: t('ui.inAppChannel'),
                  tone: unreadNotifs > 0 ? 'amber' : 'green',
                  icon: 'alert',
                  href: '/app/notifications',
                },
                {
                  id: 'farm',
                  label: t('ui.surfaceDossiers'),
                  value: formatAreaHa(tiles.totalAreaHa ?? 0, locale),
                  subtitle: t('ui.parcelleSVerif', { value: formatNumber(tiles.plots ?? 0, locale), verifCount: formatNumber(verifCount, locale) }),
                  badgeText: `${doneCriteria}/${totalCriteria}`,
                  badgeSubtext: t('ui.completude'),
                  tone: 'green',
                  icon: 'shield',
                  href: '/app/verification',
                },
              ]}
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <HorizonTrackListCard
                title={t('ui.conversationsActives')}
                items={trackItems}
                viewAllHref="/app/messages"
                emptyMessage={t('ui.aucuneConversation')}
              />

              <HorizonQuadMetricsCard
                title={t('ui.raccourcisIndicateurs')}
                cells={[
                  {
                    id: 'a-farms',
                    value: formatNumber(tiles.plots ?? 0, locale),
                    label: t('ui.parcellesRattachees'),
                    bars: [35, 56, 70, (tiles.plots ?? 0) > 0 ? 84 : 18],
                    tone: 'green',
                    // Parcelles et productions : seulement si le compte peut les lire (sinon 403).
                    ...(peut('plots.read') ? { href: '/app/plots' } : {}),
                  },
                  {
                    id: 'a-crops',
                    value: formatNumber(tiles.activeCrops ?? 0, locale),
                    label: t('ui.culturesSuivies'),
                    bars: [28, 48, 62, (tiles.activeCrops ?? 0) > 0 ? 80 : 18],
                    tone: 'blue',
                    ...(peut('productions.read') ? { href: '/app/productions' } : {}),
                  },
                  {
                    id: 'a-msg',
                    value: formatNumber(convItems.length, locale),
                    label: t('ui.filsDeDiscussion'),
                    bars: [32, 52, 68, convItems.length > 0 ? 82 : 18],
                    tone: 'amber',
                    href: '/app/messages',
                  },
                  {
                    id: 'a-ver',
                    value: formatNumber(verifCount, locale),
                    label: t('ui.demandesVerification'),
                    bars: [25, 44, 58, verifCount > 0 ? 78 : 18],
                    tone: 'green',
                    href: '/app/verification',
                  },
                ]}
              />

              <HorizonDonutCard
                title={t('ui.etatDuDossierCompte')}
                totalValue={`${doneCriteria}/${totalCriteria}`}
                totalLabel={t('ui.criteres')}
                segments={[
                  { label: t('ui.criteresValides'), value: doneCriteria, tone: 'green' },
                  { label: t('ui.restants'), value: Math.max(0, totalCriteria - doneCriteria), tone: 'amber' },
                  { label: t('ui.verifications'), value: verifCount, tone: 'blue' },
                ]}
              />
            </div>

            <HorizonAreaChartCard
              title={t('ui.activiteMensuelleDuCompte')}
              primaryLabel={t('ui.evenements')}
              points={activitySeries}
              emptyMessage={t('ui.aucuneActiviteHorodateeRecenteSurVotre')}
            />
          </>
        )}
      </HorizonShell>
    </AuthGate>
  );
}
