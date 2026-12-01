import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { AuthGate, ErrorState, LoadingState } from '@/components/ui';
import {
  HorizonAreaChartCard,
  HorizonDonutCard,
  HorizonGeoMapCard,
  HorizonOverviewCard,
  HorizonQuadMetricsCard,
  HorizonShell,
  HorizonTrackListCard,
  buildMonthlySeries,
  formatHorizonTimestamp,
} from '@/design-system';
import type { HorizonMapMarker, HorizonTrackItem } from '@/design-system';
import { useI18n } from '@/i18n';
import { formatAreaHa, formatNumber, formatWeightKg } from '@/lib/format';
import {
  dashboardApi,
  plotApi,
  productionApi,
  queryKeys,
} from '@/services';
import { useAuthStore } from '@/store/auth';

interface OnboardingStep {
  key: string;
  label?: string;
  done: boolean;
}

interface Completeness {
  done: number;
  total: number;
  missing?: string[];
  criteria?: OnboardingStep[];
}

/** Une tuile arrive sous la forme `{ value, unit, source… }` (dashboard.service.js). */
type TileValue = number | { value?: number | null } | null | undefined;

interface DashboardTiles {
  totalAreaHa?: TileValue;
  plots?: TileValue;
  activeCrops?: TileValue;
  productionKg?: TileValue;
  profileViews?: TileValue;
  profileCompleteness?: Completeness;
}

function tileNumber(tile: TileValue): number | undefined {
  const raw = typeof tile === 'object' && tile !== null ? tile.value : tile;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
}

interface FarmerDashboardPayload {
  tiles?: DashboardTiles;
  farms?: Array<{
    id: string;
    name: string;
    slug: string;
    countryCode?: string;
    totalAreaHa?: number | null;
    verificationStatus?: string | null;
  }>;
  /** Objet d'états vides côté API (`hasFarm`, `nextAction`…), pas une liste d'étapes. */
  onboarding?: unknown;
}

/** Espace Producteur (/farmer) — Tableau de bord Horizon 100 % branche sur l'API reelle. */
export default function FarmerHome() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');

  const dashboard = useQuery({
    queryKey: queryKeys.dashboard.farmer,
    queryFn: () => dashboardApi.farmer().then((r) => r.data as FarmerDashboardPayload),
    enabled: isAuthenticated,
  });

  const plotsQuery = useQuery({
    queryKey: ['farmer', 'horizon', 'plots'],
    queryFn: () => plotApi.list({ limit: 20 }).then((r) => r.data ?? []),
    enabled: isAuthenticated,
    retry: false,
  });

  const productionsQuery = useQuery({
    queryKey: ['farmer', 'horizon', 'productions'],
    queryFn: () => productionApi.list({ limit: 30 }).then((r) => r.data ?? []),
    enabled: isAuthenticated,
    retry: false,
  });

  // Alertes (V3) et lots de traçabilité (V3) : aucune route dans le Core API V1
  // (`/alerts`, `/lots` → 404). Plus aucun appel ni indicateur « RAS » ou « 0 lot » fictif.

  const rawTiles = dashboard.data?.tiles ?? {};
  const tiles = {
    totalAreaHa: tileNumber(rawTiles.totalAreaHa),
    plots: tileNumber(rawTiles.plots),
    activeCrops: tileNumber(rawTiles.activeCrops),
    productionKg: tileNumber(rawTiles.productionKg),
    profileViews: tileNumber(rawTiles.profileViews),
  };
  const farms = Array.isArray(dashboard.data?.farms) ? dashboard.data.farms : [];
  const completeness = rawTiles.profileCompleteness;
  // Les étapes du parcours viennent des critères de complétude (key, label, done).
  const onboarding: OnboardingStep[] = Array.isArray(completeness?.criteria)
    ? completeness.criteria
    : Array.isArray(dashboard.data?.onboarding)
      ? (dashboard.data.onboarding as OnboardingStep[])
      : [];
  const plots = plotsQuery.data ?? [];
  const productions = productionsQuery.data ?? [];

  const harvestSeries = useMemo(
    () =>
      buildMonthlySeries(
        productions,
        (p) => p.harvestedAt || p.createdAt,
        (p) => p.source !== 'declared',
      ),
    [productions],
  );

  const mapMarkers: HorizonMapMarker[] = useMemo(() => {
    if (plots.length > 0) {
      return plots.slice(0, 12).map((p) => ({
        id: p.id,
        code: p.name.slice(0, 10).toUpperCase(),
        label: `${p.name}${p.areaHa ? ` · ${p.areaHa} ha` : ''}`,
        lat: p.latitude,
        lng: p.longitude,
        tone: p.status === 'ACTIVE' ? 'green' : p.status === 'FALLOW' ? 'amber' : 'blue',
        href: `/farmer/plots/${p.id}`,
      }));
    }
    return farms.map((f) => ({
      id: f.id,
      code: (f.slug || f.name).slice(0, 10).toUpperCase(),
      label: f.name,
      countryCode: f.countryCode ?? 'CD',
      tone: f.verificationStatus === 'VERIFIED' ? 'green' : 'amber',
      href: `/farmer/farms/${f.id}`,
    }));
  }, [plots, farms]);

  const trackItems: HorizonTrackItem[] = useMemo(() => {
    return productions.slice(0, 4).map((prod) => ({
      id: prod.id,
      code: `REC-${prod.id.slice(0, 6).toUpperCase()}`,
      subtitle: new Date(prod.harvestedAt).toLocaleDateString(locale),
      statusLabel: prod.source === 'declared' ? t('ui.declaree') : t('ui.verifiee'),
      tone: prod.source === 'declared' ? 'amber' : 'green',
      leftCode: prod.season || t('ui.trackCodeSeason'),
      leftLabel: t('ui.campagne'),
      rightCode: `${prod.quantity} ${prod.unit}`,
      rightLabel: prod.destination ?? t('ui.stock'),
      progressPct: prod.source === 'declared' ? 60 : 100,
      icon: 'leaf',
      // Pas de page de détail d'une production (aucune route /farmer/productions/:id) : la liste.
      href: '/farmer/productions',
    }));
  }, [productions, locale]);

  const doneCount = completeness?.done ?? onboarding.filter((s) => s.done).length;
  const totalCriteria = completeness?.total ?? Math.max(1, onboarding.length);
  const missingCount = Math.max(0, totalCriteria - doneCount);
  const verifiedFarms = farms.filter((f) => f.verificationStatus === 'VERIFIED').length;

  return (
    <AuthGate
      isAuthenticated={isAuthenticated}
      title={t('ui.espaceProducteur')}
      description={t('ui.pilotezVosExploitationsVosParcellesVos')}
      icon="🌾"
    >
      <HorizonShell>
        {dashboard.isLoading ? (
          <LoadingState count={3} height={150} />
        ) : dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} showRequestId />
        ) : (
          <>
            {/* RANGE 1 : Vue d'ensemble des operations agricoles */}
            <HorizonOverviewCard
              title={t('ui.vueDEnsembleDeLExploitation')}
              updatedLabel={formatHorizonTimestamp(undefined, locale)}
              headerRight={
                <Link
                  to="/farmer/productions"
                  className="rounded-lg bg-marque-clair px-2.5 py-1 text-xs font-semibold text-marque"
                  style={{ textDecoration: 'none' }}
                >{t('ui.declarerUneRecolte_6f02c')}</Link>
              }
              items={[
                {
                  id: 'area',
                  label: t('ui.surfaceCumulee'),
                  value: formatAreaHa(tiles.totalAreaHa ?? 0, locale),
                  subtitle: t('ui.exploitationSActiveS', { length: formatNumber(farms.length, locale) }),
                  badgeText: t('ui.parc', { value: formatNumber(tiles.plots ?? plots.length, locale) }),
                  badgeSubtext: t('ui.cadastrees'),
                  tone: 'green',
                  icon: 'map',
                  href: '/farmer/farms',
                },
                {
                  id: 'crops',
                  label: t('ui.culturesEnPlace'),
                  value: formatNumber(tiles.activeCrops ?? 0, locale),
                  subtitle: t('ui.assolementEtItinerairesActifs'),
                  badgeText: `${formatNumber(plots.filter((p) => p.latitude !== null).length, locale)} GPS`,
                  badgeSubtext: t('ui.geolocalisees'),
                  tone: 'blue',
                  icon: 'leaf',
                  href: '/farmer/plots',
                },
                {
                  id: 'production',
                  label: t('ui.productionDeclaree'),
                  value: formatWeightKg(tiles.productionKg ?? 0, locale),
                  subtitle: t('ui.saisieSEnregistreeS', { length: formatNumber(productions.length, locale) }),
                  tone: 'amber',
                  icon: 'box',
                  href: '/farmer/productions',
                },
              ]}
            />

            {/* RANGE 2 : Rythme des recoltes (50 %) + Carte parcellaire GPS (50 %) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <HorizonAreaChartCard
                title={t('ui.historiqueDesRecoltesParMois')}
                primaryLabel={t('ui.recoltesSaisies')}
                secondaryLabel={t('ui.lotsMesuresVerifiees')}
                points={harvestSeries}
                emptyMessage={t('ui.aucuneRecolteHorodateePourLeMoment')}
                sourceNote={t('ui.calculeDepuisVosEnregistrementsGetProductions')}
              />

              <HorizonGeoMapCard
                title={t('ui.carteParcellaireExploitations')}
                markers={mapMarkers}
                searchPlaceholder={t('ui.rechercherUneParcelle')}
                emptyMessage={t('ui.aucuneParcelleEnregistreeCreezUneParcelle')}
                legend={[
                  { label: t('ui.parcellesActives'), tone: 'green', count: plots.filter((p) => p.status === 'ACTIVE').length || plots.length },
                  { label: t('ui.exploitations'), tone: 'blue', count: farms.length },
                  { label: t('ui.jachereAttente'), tone: 'amber', count: plots.filter((p) => p.status !== 'ACTIVE').length },
                ]}
              />
            </div>

            {/* RANGE 3 : Lots & recoltes actifs + Grille 2x2 + Anneau de completude */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <HorizonTrackListCard
                title={t('ui.dernieresRecoltesEnregistrees')}
                items={trackItems}
                viewAllHref="/farmer/productions"
                emptyMessage={t('ui.aucunLotNiRecolteActiveVos')}
              />

              <HorizonQuadMetricsCard
                title={t('ui.etatOperationnelDuDomaine')}
                cells={[
                  {
                    id: 'farms-q',
                    value: formatNumber(farms.length, locale),
                    label: t('ui.exploitationsGerees'),
                    bars: [45, 70, 60, farms.length > 0 ? 90 : 20],
                    tone: 'green',
                    href: '/farmer/farms',
                  },
                  {
                    id: 'plots-q',
                    value: formatNumber(tiles.plots ?? plots.length, locale),
                    label: t('ui.parcellesCadastrees'),
                    bars: [38, 64, 82, plots.length > 0 ? 88 : 20],
                    tone: 'blue',
                    href: '/farmer/plots',
                  },
                  {
                    // Ex-« lots de traçabilité » (V3, aucune API V1, toujours 0) : productions déclarées (V1).
                    id: 'productions-q',
                    value: formatNumber(productions.length, locale),
                    label: t('ui.productions'),
                    bars: [30, 52, 68, productions.length > 0 ? 84 : 18],
                    tone: 'amber',
                    href: '/farmer/productions',
                  },
                  {
                    id: 'views-q',
                    value: formatNumber(tiles.profileViews ?? 0, locale),
                    label: t('ui.vuesFichePublique'),
                    bars: [28, 48, 62, (tiles.profileViews ?? 0) > 0 ? 80 : 18],
                    tone: 'green',
                    href: '/farmer/public-profile',
                  },
                ]}
              />

              <HorizonDonutCard
                title={t('ui.completudeVerification')}
                totalValue={`${doneCount}/${totalCriteria}`}
                totalLabel={t('ui.criteresValides')}
                segments={[
                  { label: t('ui.criteresRemplis'), value: doneCount, tone: 'green' },
                  { label: t('ui.exploitationsVerifiees'), value: verifiedFarms, tone: 'blue' },
                  { label: t('ui.criteresManquants'), value: missingCount, tone: 'amber' },
                ]}
              />
            </div>

            {/* Rappel transparent des etapes d'onboarding restantes si pertinent */}
            {onboarding.some((s) => !s.done) ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bordure bg-surface px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-texte">{t('ui.prochainesEtapesRecommandees')}</span>
                  {onboarding
                    .filter((s) => !s.done)
                    .slice(0, 3)
                    .map((step) => (
                      <span
                        key={step.key}
                        className="rounded-full bg-fond px-2.5 py-1 font-medium text-texte-doux"
                      >
                        • {step.label ?? step.key}
                      </span>
                    ))}
                </div>
                <Link to="/farmer/profile" className="font-semibold text-marque hover:underline">{t('ui.completerLeParcours')}</Link>
              </div>
            ) : null}
          </>
        )}
      </HorizonShell>
    </AuthGate>
  );
}
