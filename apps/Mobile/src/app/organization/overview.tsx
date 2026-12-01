import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { AppHeader } from '@/components/app/AppHeader';
import {
  AuthGate,
  Button,
  Card,
  ErrorState,
  LoadingState,
  MobileHorizonDonutCard,
  MobileHorizonOverviewCard,
  MobileHorizonTrackCard,
  PressableCard,
  Reveal,
  Screen,
  Section,
  Text,
} from '@/components/ui';
import { useI18n, tr } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { authApi, cooperativeApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

const SHORTCUTS = [
  { href: '/organization/profile', get label() { return tr('ui.profil'); }, get hint() { return tr('ui.identiteDeLOrganisation'); } },
  { href: '/organization/members', get label() { return tr('ui.membres'); }, get hint() { return tr('ui.accesRolesConsentements'); } },
  { href: '/organization/farms', get label() { return tr('ui.exploitations'); }, get hint() { return tr('ui.sitesRattaches'); } },
  { href: '/organization/production-summary', get label() { return tr('ui.production'); }, get hint() { return tr('ui.volumesConsolides'); } },
  { href: '/organization/verification', get label() { return tr('ui.verification_bb27a'); }, get hint() { return tr('ui.niveauDePreuve'); } },
  { href: '/organization/invitations', get label() { return tr('ui.invitations'); }, get hint() { return tr('ui.membresEnAttente'); } },
  { href: '/organization/member-import', get label() { return tr('ui.importCsv'); }, get hint() { return tr('ui.ajoutEnMasse'); } },
] as const;

/** Vue d'ensemble Organisation Mobile (/organization/overview) — Design Horizon 100 % API reelle. */
export default function OrganizationOverview() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => authApi.me().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });

  const organizationId = me.data?.activeOrganizationId ?? null;
  const activeOrgName =
    me.data?.user.organizations.find((o) => o.id === organizationId)?.name ?? t('ui.organisationActive');
  // Consolidation de la coopérative — mêmes appels que le Web (/organization/overview) :
  // strictement limitée aux membres ayant consenti (COOP-03). Absente pour une entreprise.
  const coop = useQuery({
    queryKey: queryKeys.cooperatives.current,
    queryFn: () => cooperativeApi.current().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const coopId = coop.data?.id ?? '';
  const consolidation = useQuery({
    queryKey: queryKeys.cooperatives.overview(coopId),
    queryFn: () => cooperativeApi.overview(coopId).then((r) => r.data),
    enabled: isAuthenticated && Boolean(coopId),
    retry: false,
  });
  const ov = consolidation.data;
  const byCrop = ov?.productions?.byCrop ?? [];
  const totalKg = byCrop.reduce((acc, row) => acc + (Number(row.quantityKg) || 0), 0);

  const counts = me.data?.counts;
  const pct = Math.round(me.data?.completeness.percent ?? 0);

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader
        title={t('ui.pilotageOrganisation')}
        subtitle={activeOrgName}
        ctaLabel={t('ui.membres')}
        onCtaPress={() => router.push('/organization/members')}
      />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.organisation_6e99c')} icon="business-outline">
          {me.isLoading ? (
            <LoadingState count={2} height={110} />
          ) : me.isError ? (
            <ErrorState error={me.error} onRetry={() => void me.refetch()} />
          ) : !organizationId ? (
            <Card tone="pale">
              <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.aucuneOrganisationActiveSurCeCompte')}</Text>
              <Button
                label={t('ui.creerUneOrganisation')}
                variant="primary"
                onPress={() => router.push('/organization/create')}
                style={styles.mt}
              />
            </Card>
          ) : (
            <>
              {coop.data && ov ? (
                <>
                  <Card tone="pale">
                    <Text preset="caption" color={COLORS.forestGreen}>
                      {`${t('ui.perimetreDesDonneesCoop03')} ${ov.plots?.scope ?? ''} (${ov.productions?.source ?? ''})`}
                    </Text>
                  </Card>
                  <MobileHorizonOverviewCard
                    title={t('ui.consolidation', { coopName: coop.data.organization?.name ?? t('ui.cooperative') })}
                    items={[
                      {
                        id: 'total-members',
                        label: t('ui.membresTotaux'),
                        value: formatNumber(ov.members.total, locale),
                        subtitle: t('ui.avecConsentementActif', { withPlotsConsent: formatNumber(ov.members.withPlotsConsent, locale) }),
                        badge: ov.members.total > 0 ? `${Math.round((ov.members.withPlotsConsent / ov.members.total) * 100)}%` : '0%',
                        tone: 'green',
                        icon: 'people-outline',
                        onPress: () => router.push('/organization/members'),
                      },
                      {
                        id: 'plots',
                        label: t('ui.parcellesPartagees'),
                        value: formatNumber(ov.plots.count, locale),
                        subtitle: t('ui.membresAyantAccordePlotsShare'),
                        badge: `${formatNumber(ov.plots.totalAreaHa, locale, 2)} ha`,
                        tone: 'blue',
                        icon: 'map-outline',
                      },
                      {
                        id: 'kg',
                        label: t('ui.recoltesConsolidees'),
                        value: `${formatNumber(totalKg, locale)} kg`,
                        subtitle: ov.productions.scope ?? '',
                        badge: t('ui.cultureS', { length: formatNumber(byCrop.length, locale) }),
                        tone: 'amber',
                        icon: 'cube-outline',
                        onPress: () => router.push('/organization/production-summary'),
                      },
                      {
                        // Parité Web : commercialisation groupée (lots agrégés des déclarations membres).
                        id: 'sales',
                        label: t('ui.commercialisationGroupee'),
                        value: `${formatNumber(byCrop.reduce((a, r) => a + r.records, 0), locale)} lots`,
                        subtitle: t('ui.agregesDepuisLesDeclarationsMembres'),
                        tone: 'green',
                        icon: 'car-outline',
                      },
                    ]}
                  />
                  <MobileHorizonTrackCard
                    title={t('ui.recoltesConsolidees')}
                    items={byCrop.map((row, idx) => ({
                      id: `${row.cropId}-${idx}`,
                      code: (row.crop || row.cropId).slice(0, 10).toUpperCase(),
                      subtitle: t('ui.saisieS', { records: formatNumber(row.records, locale) }),
                      statusLabel: `${formatNumber(Number(row.quantityKg) || 0, locale)} kg`,
                      tone: idx % 2 === 0 ? 'green' : 'blue',
                      leftCode: t('ui.membres'),
                      rightCode: 'COOP',
                      ...(totalKg > 0 ? { progressPct: Math.min(100, Math.max(15, Math.round(((Number(row.quantityKg) || 0) / totalKg) * 100))) } : {}),
                      icon: 'leaf-outline',
                      onPress: () => router.push('/organization/production-summary'),
                    }))}
                  />
                  <MobileHorizonOverviewCard
                    title={t('ui.indicateursDeCouverture')}
                    items={[
                      { id: 'c1', label: t('ui.adherentsCooperative'), value: formatNumber(ov.members.total, locale), subtitle: t('ui.membres'), tone: 'green', icon: 'people-outline' },
                      { id: 'c2', label: t('ui.consentementsActifs'), value: formatNumber(ov.members.withPlotsConsent, locale), subtitle: t('ui.membres'), tone: 'blue', icon: 'checkmark-circle-outline' },
                      { id: 'c3', label: t('ui.parcellesVisibles'), value: formatNumber(ov.plots.count, locale), subtitle: t('ui.parcelles'), tone: 'amber', icon: 'map-outline' },
                      { id: 'c4', label: t('ui.filieresActives'), value: formatNumber(byCrop.length, locale), subtitle: t('ui.cultureS', { length: formatNumber(byCrop.length, locale) }), tone: 'green', icon: 'leaf-outline' },
                    ]}
                  />
                  <MobileHorizonDonutCard
                    title={t('ui.partageDesDonneesMembres')}
                    totalValue={formatNumber(ov.members.total, locale)}
                    totalLabel={t('ui.membres')}
                    segments={[
                      { label: t('ui.avecConsentement'), value: ov.members.withPlotsConsent, tone: 'green' },
                      { label: t('ui.horsPerimetre'), value: Math.max(0, ov.members.total - ov.members.withPlotsConsent), tone: 'neutral' },
                    ]}
                  />
                </>
              ) : consolidation.isError ? (
                <ErrorState error={consolidation.error} onRetry={() => void consolidation.refetch()} />
              ) : null}
              <MobileHorizonOverviewCard
                title={activeOrgName}
                items={[
                  {
                    id: 'farms',
                    label: t('ui.exploitations'),
                    value: formatNumber(counts?.farms ?? 0, locale),
                    subtitle: t('ui.sitesRattaches'),
                    tone: 'green',
                    icon: 'home-outline',
                    onPress: () => router.push('/organization/farms'),
                  },
                  {
                    id: 'plots',
                    label: t('ui.parcelles'),
                    value: formatNumber(counts?.plots ?? 0, locale),
                    subtitle: t('ui.sousConsentement'),
                    tone: 'blue',
                    icon: 'map-outline',
                    onPress: () => router.push('/organization/production-summary'),
                  },
                  {
                    id: 'prods',
                    label: t('ui.productions'),
                    value: formatNumber(counts?.productions ?? 0, locale),
                    subtitle: t('ui.volumesConsolides'),
                    tone: 'amber',
                    icon: 'stats-chart-outline',
                    onPress: () => router.push('/organization/production-summary'),
                  },
                  {
                    id: 'comp',
                    label: t('ui.completudeProfil'),
                    value: `${pct}%`,
                    subtitle: t('ui.dossierStructure'),
                    badge: pct >= 80 ? t('ui.complet') : t('ui.enCours_bc9b5'),
                    tone: pct >= 80 ? 'green' : 'amber',
                    icon: 'shield-checkmark-outline',
                    onPress: () => router.push('/organization/verification'),
                  },
                ]}
              />

              <MobileHorizonDonutCard
                title={t('ui.repartitionDesActifsRattaches')}
                totalValue={`${pct}%`}
                totalLabel={t('ui.completude_2d727')}
                segments={[
                  { label: t('ui.exploitations'), value: counts?.farms ?? 0, tone: 'green' },
                  { label: t('ui.parcelles'), value: counts?.plots ?? 0, tone: 'blue' },
                  { label: t('ui.productions'), value: counts?.productions ?? 0, tone: 'amber' },
                ]}
              />

              <View style={styles.grid}>
                {SHORTCUTS.map((item, index) => (
                  <Reveal key={item.href} index={index} variant="up" style={styles.cell}>
                    <PressableCard onPress={() => router.push(item.href as never)}>
                      <Text preset="bodyMedium">{item.label}</Text>
                      <Text preset="caption" color={COLORS.slateGray}>
                        {item.hint}
                      </Text>
                    </PressableCard>
                  </Reveal>
                ))}
              </View>
            </>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  mt: { marginTop: SPACING.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  cell: { flexGrow: 1, flexBasis: '46%' },
});
