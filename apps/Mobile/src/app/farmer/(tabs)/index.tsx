import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { FarmerHeader } from '@/components/farmer/FarmerHeader';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  MobileHorizonAreaCard,
  MobileHorizonDonutCard,
  MobileHorizonGeoCard,
  MobileHorizonOverviewCard,
  Screen,
  Section,
  Text,
} from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import { serieMensuelle, valeurTuile, type MarqueurCarte } from '@/lib/tableau-de-bord';
import { authApi, dashboardApi, plotApi, productionApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

/** Espace Producteur Mobile (/farmer) — Design Horizon 100 % API reelle (sans texte debug). */
export default function FarmerHome() {
  const { t, locale } = useI18n();

  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => authApi.me().then((r) => r.data) });
  const plots = useQuery({
    // Même volume que le Web (20 parcelles chargées, 12 marqueurs au plus sur la carte).
    queryKey: queryKeys.plots.list({ limit: 20 }),
    queryFn: () => plotApi.list({ limit: 20 }).then((r) => r.data),
  });
  const dashboard = useQuery({
    queryKey: queryKeys.dashboard.farmer,
    queryFn: () => dashboardApi.farmer().then((r) => r.data as Record<string, unknown>),
  });
  // Récoltes récentes — même source que le tableau de bord Web (productionApi.list).
  const productions = useQuery({
    queryKey: queryKeys.productions.list({ limit: 30 }),
    queryFn: () => productionApi.list({ limit: 30 }).then((r) => r.data ?? []),
  });
  // Alertes (V3) : aucune route `/alerts` dans le Core API V1 (404) — plus d'appel,
  // plus de tuile « rien à signaler » fictive ni de lien vers l'écran V3 des alertes (miroir du Web).

  const items = plots.data ?? [];
  const tiles = ((dashboard.data ?? {}).tiles ?? {}) as Record<string, unknown>;
  // Parité Web (tableau de bord producteur) : mêmes tuiles du même `GET /dashboard`.
  // Chaque tuile est un objet `{ value, unit, source }` : `Number(tuile)` valait 0.
  const totalAreaHa = valeurTuile(tiles.totalAreaHa);
  const culturesEnPlace = valeurTuile(tiles.activeCrops);
  const productionKg = valeurTuile(tiles.productionKg);
  const farmCount = valeurTuile(tiles.farms);
  const activePlots = valeurTuile(tiles.activePlots);
  const harvestRecords = valeurTuile(tiles.harvestRecords);
  const vuesFiche = valeurTuile(tiles.profileViews);
  // Complétude et exploitations : mêmes règles que l'anneau Web « Complétude & vérification ».
  const criteres = me.data?.completeness?.criteria ?? [];
  const criteresRemplis = criteres.filter((c) => c.done).length;
  const totalCriteres = me.data?.completeness?.total ?? Math.max(1, criteres.length);
  const fermes = (Array.isArray((dashboard.data ?? {}).farms) ? (dashboard.data as { farms: Array<Record<string, unknown>> }).farms : []) as Array<{
    id: string;
    name: string;
    slug?: string | null;
    countryCode?: string | null;
    verificationStatus?: string | null;
  }>;
  const fermesVerifiees = fermes.filter((f) => f.verificationStatus === 'VERIFIED').length;
  // Carte parcellaire : parcelles géolocalisées, sinon exploitations par pays (même calcul que le Web).
  const marqueurs: MarqueurCarte[] = useMemo(
    () =>
      items.length > 0
        ? items.slice(0, 12).map((p) => ({
            id: p.id,
            code: p.name.slice(0, 10).toUpperCase(),
            label: `${p.name}${p.areaHa ? ` · ${p.areaHa} ha` : ''}`,
            lat: p.latitude,
            lng: p.longitude,
            tone: p.status === 'ACTIVE' ? 'green' : p.status === 'FALLOW' ? 'amber' : 'blue',
            onPress: () => router.push(`/farmer/plots/${p.id}` as never),
          }))
        : fermes.map((f) => ({
            id: f.id,
            code: (f.slug || f.name).slice(0, 10).toUpperCase(),
            label: f.name,
            countryCode: f.countryCode ?? 'CD',
            tone: f.verificationStatus === 'VERIFIED' ? 'green' : 'amber',
            onPress: () => router.push(`/farmer/farms/${f.id}` as never),
          })),
    [items, fermes],
  );
  // Historique des récoltes par mois : même calcul que le Web (date de récolte, sinon de saisie).
  const serieRecoltes = useMemo(
    () => serieMensuelle(productions.data ?? [], (p) => p.harvestedAt || p.createdAt),
    [productions.data],
  );
  const criteresManquants = (me.data?.completeness?.criteria ?? []).filter((c) => !c.done);

  return (
    <Screen background={COLORS.naturalWhite}>
      <FarmerHeader title={t('farmer.title')} subtitle={t('ui.pilotageTempsReelDeVosExploitations')} />

      <Section bare contentStyle={styles.section}>
        {me.isLoading ? (
          <LoadingState count={3} height={110} />
        ) : me.isError ? (
          <ErrorState error={me.error} onRetry={() => void me.refetch()} />
        ) : (
          <>
            <MobileHorizonOverviewCard
              title={t('ui.vueDEnsembleAgricole')}
              items={[
                {
                  id: 'farms',
                  label: t('farmer.farms'),
                  value: formatNumber(farmCount, locale),
                  subtitle: totalAreaHa > 0 ? t('ui.haCumules', { totalAreaHa: formatNumber(totalAreaHa, locale, 1) }) : t('ui.domaineActif'),
                  badge: t('ui.sites'),
                  tone: 'green',
                  icon: 'home-outline',
                  onPress: () => router.push('/farmer/farms'),
                },
                {
                  id: 'plots',
                  label: t('farmer.plots'),
                  value: formatNumber(activePlots, locale),
                  subtitle: t('ui.parcellesActives'),
                  badge: 'GPS',
                  tone: 'blue',
                  icon: 'map-outline',
                  onPress: () => router.push('/farmer/plots'),
                },
                {
                  id: 'productions',
                  label: t('farmer.productions'),
                  value: formatNumber(harvestRecords, locale),
                  subtitle: productionKg > 0 ? `${formatNumber(productionKg, locale)} kg` : t('ui.campagnesSaisies'),
                  badge: t('ui.recoltes'),
                  tone: 'amber',
                  icon: 'leaf-outline',
                  onPress: () => router.push('/farmer/productions'),
                },
                {
                  id: 'crops',
                  label: locale === 'en' ? 'Crops in the field' : 'Cultures en place',
                  value: formatNumber(culturesEnPlace, locale),
                  subtitle: locale === 'en' ? 'Active rotations' : 'Assolements actifs',
                  tone: 'green',
                  icon: 'nutrition-outline',
                  onPress: () => router.push('/farmer/plots'),
                },
                {
                  id: 'views',
                  label: locale === 'en' ? 'Public profile' : 'Fiche publique',
                  value: formatNumber(vuesFiche, locale),
                  subtitle: locale === 'en' ? 'Views' : 'Consultations',
                  tone: 'blue',
                  icon: 'globe-outline',
                  onPress: () => router.push('/farmer/public-profile'),
                },
              ]}
            />

            {criteresManquants.length > 0 ? (
              <Card tone="white" style={styles.actions}>
                <Text preset="h3" color={COLORS.textPrimary}>{locale === 'en' ? 'Recommended next steps' : 'Prochaines étapes recommandées'}</Text>
                {criteresManquants.slice(0, 5).map((critere) => (
                  <View key={critere.key} style={styles.etape}>
                    <View style={styles.puceEtape} />
                    <Text preset="bodySm" color={COLORS.textPrimary} style={styles.flexEtape}>{critere.label}</Text>
                  </View>
                ))}
                <Button
                  label={locale === 'en' ? 'Complete my file' : 'Compléter mon dossier'}
                  onPress={() => router.push('/farmer/verification')}
                  variant="outline"
                  size="sm"
                  icon="shield-checkmark-outline"
                />
              </Card>
            ) : null}

            <Card tone="white" style={styles.actions}>
              <Text preset="h3" color={COLORS.textPrimary}>{t('ui.operationsRapides')}</Text>
              <View style={styles.actionRow}>
                <Button label="Nouvelle exploitation" onPress={() => router.push('/farmer/farms/create')} variant="primary" size="sm" icon="add" />
                <Button label={t('farmer.newPlot')} onPress={() => router.push('/farmer/plots/create')} variant="primary" size="sm" icon="add" />
                <Button label={t('ui.declarerRecolte')} onPress={() => router.push('/farmer/productions')} variant="outline" size="sm" icon="leaf-outline" />
                <Button label={t('ui.diagnosticSol')} onPress={() => router.push('/farmer/soil')} variant="outline" size="sm" icon="flask-outline" />
              </View>
            </Card>

            {plots.isLoading ? (
              <LoadingState count={2} height={90} />
            ) : plots.isError ? (
              <ErrorState error={plots.error} onRetry={() => void plots.refetch()} />
            ) : items.length === 0 ? (
              <EmptyState
                title={t('farmer.noPlots')}
                description={t('ui.uneParcelleLocaliseeActiveLaMeteo')}
                icon="map-outline"
                action={{ label: t('farmer.newPlot'), onPress: () => router.push('/farmer/plots/create') }}
              />
            ) : (
              <Card tone="white" style={styles.actions}>
                <Text preset="h3" color={COLORS.textPrimary}>{t('ui.parcellesActivesProvenance')}</Text>
                {items.slice(0, 4).map((plot) => (
                  <View key={plot.id} style={styles.etape}>
                    <View style={styles.puceEtape} />
                    <View style={styles.flexEtape}>
                      <Text preset="bodySm" color={COLORS.textPrimary}>{plot.name} · {plot.status}</Text>
                      <Text preset="caption" color={COLORS.slateGray}>
                        {plot.areaHa !== null ? `${formatNumber(plot.areaHa, locale, 1)} ha` : t('ui.nonRenseignee')}
                        {plot.updatedAt ? ` · ${formatRelative(plot.updatedAt, locale)}` : ''}
                      </Text>
                    </View>
                    <Button label="Voir" variant="ghost" size="sm" onPress={() => router.push(`/farmer/plots/${plot.id}` as never)} />
                  </View>
                ))}
              </Card>
            )}

            <Card tone="white" style={styles.actions}>
              <Text preset="h3" color={COLORS.textPrimary}>{t('ui.recoltes')}</Text>
              {productions.isLoading ? <LoadingState count={2} height={54} /> : null}
              {productions.isError ? <ErrorState error={productions.error} onRetry={() => void productions.refetch()} /> : null}
              {!productions.isLoading && !productions.isError && (productions.data ?? []).length === 0 ? (
                <EmptyState title={t('ui.aucuneRecolte')} description={t('ui.declarezUneRecoltePourSuivreVos')} icon="leaf-outline" />
              ) : null}
              {(productions.data ?? []).slice(0, 4).map((production) => (
                <View key={production.id} style={styles.etape}>
                  <View style={styles.puceEtape} />
                  <View style={styles.flexEtape}>
                    <Text preset="bodySm" color={COLORS.textPrimary}>
                      {production.crop?.names?.[locale] ?? production.crop?.names?.fr ?? production.crop?.slug ?? t('ui.culture')}
                    </Text>
                    <Text preset="caption" color={COLORS.slateGray}>
                      {`${formatNumber(production.quantity, locale, 1)} ${production.unit} · ${new Date(production.harvestedAt).toLocaleDateString(locale)}`}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>

            <MobileHorizonAreaCard
              title={t('ui.historiqueDesRecoltesParMois')}
              seriesLabel={t('ui.recoltesSaisies')}
              points={serieRecoltes}
              emptyMessage={t('ui.aucuneRecolteHorodateePourLeMoment')}
            />

            <MobileHorizonGeoCard
              title={t('ui.carteParcellaireExploitations')}
              markers={marqueurs}
              emptyMessage={t('ui.aucuneParcelleEnregistreeCreezUneParcelle')}
              legend={[
                { label: t('ui.parcellesActives'), tone: 'green', count: items.filter((p) => p.status === 'ACTIVE').length || items.length },
                { label: t('ui.exploitations'), tone: 'blue', count: fermes.length },
                { label: t('ui.jachereAttente'), tone: 'amber', count: items.filter((p) => p.status !== 'ACTIVE').length },
              ]}
            />

            {/* Anneau = Web « Complétude & vérification » : il décompose la COMPLÉTUDE (critères),
                et non plus des compteurs (exploitations, parcelles, récoltes) sous un total en %. */}
            <MobileHorizonDonutCard
              title={t('ui.completudeVerification')}
              totalValue={`${criteresRemplis}/${totalCriteres}`}
              totalLabel={t('ui.criteresValides')}
              segments={[
                { label: t('ui.criteresRemplis'), value: criteresRemplis, tone: 'green' },
                { label: t('ui.exploitationsVerifiees'), value: fermesVerifiees, tone: 'blue' },
                { label: t('ui.criteresManquants'), value: Math.max(0, totalCriteres - criteresRemplis), tone: 'amber' },
              ]}
            />
          </>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  actions: { gap: SPACING.sm },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  etape: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  puceEtape: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.warning },
  flexEtape: { flex: 1 },
});
