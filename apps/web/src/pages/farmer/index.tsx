import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { AuthGate, Button, Card, ErrorState, LoadingState, Text } from '@/components/ui';
import {
  HorizonAreaChartCard,
  HorizonDonutCard,
  HorizonGeoMapCard,
  HorizonOverviewCard,
  HorizonShell,
  buildMonthlySeries,
  formatHorizonTimestamp,
} from '@/design-system';
import type { HorizonMapMarker } from '@/design-system';
import { useI18n } from '@/i18n';
import { formatAreaHa, formatNumber, formatWeightKg } from '@/lib/format';
import { COLORS } from '@/theme';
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
  farms?: TileValue;
  totalAreaHa?: TileValue;
  plots?: TileValue;
  activePlots?: TileValue;
  activeCrops?: TileValue;
  productionKg?: TileValue;
  harvestRecords?: TileValue;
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
  const plots = plotsQuery.data ?? [];
  const productions = productionsQuery.data ?? [];
  const tiles = {
    farms: tileNumber(rawTiles.farms),
    totalAreaHa: tileNumber(rawTiles.totalAreaHa),
    plots: tileNumber(rawTiles.plots),
    activePlots: tileNumber(rawTiles.activePlots) ?? plots.filter((plot) => plot.status === 'ACTIVE').length,
    activeCrops: tileNumber(rawTiles.activeCrops),
    productionKg: tileNumber(rawTiles.productionKg),
    harvestRecords: tileNumber(rawTiles.harvestRecords),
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
                  to="/farmer/productions/create"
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
                  badgeText: `${formatNumber(tiles.activePlots ?? 0, locale)} ${t('ui.parcellesActives')}`,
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
                  subtitle: t('ui.saisieSEnregistreeS', { length: formatNumber(tiles.harvestRecords ?? productions.length, locale) }),
                  tone: 'amber',
                  icon: 'box',
                  href: '/farmer/productions',
                },
              ]}
            />

            <Card tone="white">
              <Text preset="h3" style={{ marginBottom: 12 }}>Actions rapides</Text>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <Link to="/farmer/farms/create"><Button label="Nouvelle exploitation" variant="primary" size="sm" /></Link>
                <Link to="/farmer/plots/create"><Button label="Borner une parcelle" variant="outline" size="sm" /></Link>
                <Link to="/farmer/productions/create"><Button label="Déclarer une récolte" variant="outline" size="sm" /></Link>
                <Link to="/farmer/soil"><Button label="Enregistrer une observation sol" variant="outline" size="sm" /></Link>
              </div>
            </Card>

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
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card tone="white">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <Text preset="h3">{t('ui.dernieresRecoltesEnregistrees')}</Text>
                  <Link to="/farmer/productions" className="font-semibold text-marque">{t('ui.toutVoir')}</Link>
                </div>
                {productions.length === 0 ? (
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.aucuneRecolte')}</Text>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {productions.slice(0, 5).map((production) => (
                      <div key={production.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: `1px solid ${COLORS.lightBorder}`, paddingBottom: 8 }}>
                        <div>
                          <Text preset="bodySm">{production.crop?.names?.[locale] ?? production.crop?.names?.fr ?? production.crop?.slug ?? t('ui.culture')}</Text>
                          <Text preset="caption" color={COLORS.slateGray}>
                            {production.farm?.name ?? '—'} · {new Date(production.harvestedAt).toLocaleDateString(locale)}
                          </Text>
                        </div>
                        <Text preset="bodySm" color={COLORS.livingGreen}>{`${production.quantity} ${production.unit}`}</Text>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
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
