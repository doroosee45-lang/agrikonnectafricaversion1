import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { AppHeader } from '@/components/app/AppHeader';
import {
  AuthGate,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  MobileHorizonAreaCard,
  MobileHorizonDonutCard,
  MobileHorizonGeoCard,
  MobileHorizonOverviewCard,
  MobileHorizonTrackCard,
  Screen,
  Section,
  Text,
} from '@/components/ui';
import type { MobileHorizonTrack } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { getActiveOrganizationId } from '@/lib/redirects';
import { serieMensuelle, type MarqueurCarte } from '@/lib/tableau-de-bord';
import { choisirOrganisationActive } from '@/services/organisationActive';
import { cooperativeApi, organizationApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

/**
 * Espace Organisation Mobile (/organization) — MIROIR du tableau de bord Web
 * (apps/web/src/pages/organization/index.tsx) : mêmes appels API
 * (organizationApi.list, cooperativeApi.current / overview / members), mêmes
 * indicateurs (membres et consentements, surface sous consentement, volumes
 * consolidés, structures), plus les blocs Web qui manquaient : choix de
 * l'organisation active (comptes multi-organisations), adhésions par mois,
 * consolidation coopérative et offres groupées (GET /cooperatives/:id/group-offers,
 * route V1 ; lecture seule, comme le Web qui n'a pas de page de détail).
 * Les données restent en cache : consultables hors ligne.
 */
export default function OrganizationIndex() {
  const { t, locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const queryClient = useQueryClient();
  const [orgActive, setOrgActive] = useState<string | null>(() => getActiveOrganizationId());
  // Comme le sélecteur d'en-tête du Web : change le contexte (X-Organization-Id) et recharge les données.
  const changerOrganisation = (id: string) => {
    setOrgActive(id);
    void choisirOrganisationActive(id).then(() => queryClient.invalidateQueries());
  };

  const query = useQuery({
    queryKey: queryKeys.organizations.all,
    queryFn: () => organizationApi.list().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });

  // Coopérative active (absente pour une entreprise agricole : 404 → vue des structures).
  const coop = useQuery({
    queryKey: queryKeys.cooperatives.current,
    queryFn: () => cooperativeApi.current().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const coopId = coop.data?.id ?? '';

  const overview = useQuery({
    queryKey: queryKeys.cooperatives.overview(coopId),
    queryFn: () => cooperativeApi.overview(coopId).then((r) => r.data),
    enabled: isAuthenticated && Boolean(coopId),
    retry: false,
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.cooperatives.members(coopId),
    // Même clé ET même requête que l'écran Coopérative (cache partagé cohérent).
    queryFn: () => cooperativeApi.members(coopId, { limit: 50 }).then((r) => r.data),
    enabled: isAuthenticated && Boolean(coopId),
    retry: false,
  });

  // Offres groupées de la coopérative (route V1, lecture seule) — même appel que le Web.
  const offresQuery = useQuery({
    queryKey: ['organization', 'horizon', 'group-offers', coopId],
    queryFn: () => cooperativeApi.groupOffers(coopId).then((r) => r.data ?? []),
    enabled: isAuthenticated && Boolean(coopId),
    retry: false,
  });
  const offres = offresQuery.data ?? [];

  const items = query.data ?? [];
  const coops = items.filter((o) => o.type === 'COOPERATIVE');
  const companies = items.filter((o) => o.type === 'COMPANY' || o.type === 'AGRICULTURAL_COMPANY');

  const ov = overview.data;
  const members = membersQuery.data ?? [];
  const totalMembers = ov?.members?.total ?? members.length;
  const consentedMembers = ov?.members?.withPlotsConsent ?? 0;
  const plotsCount = ov?.plots?.count ?? 0;
  const totalAreaHa = ov?.plots?.totalAreaHa ?? 0;
  const byCrop = ov?.productions?.byCrop ?? [];
  const totalCoopKg = byCrop.reduce((acc, row) => acc + (Number(row.quantityKg) || 0), 0);
  const pct = totalMembers > 0 ? Math.round((consentedMembers / totalMembers) * 100) : 0;
  // Adhésions des membres par mois : même calcul que le Web (date d'adhésion).
  const adhesions = useMemo(() => serieMensuelle(members, (m) => m.joinedAt), [members]);
  // Implantation des structures : mêmes marqueurs que le Web (une par organisation, par pays).
  const marqueurs: MarqueurCarte[] = useMemo(
    () =>
      items.map((org) => ({
        id: org.id,
        code: (org.slug ?? org.name ?? org.id).slice(0, 9).toUpperCase(),
        label: `${org.name} (${org.type})`,
        countryCode: org.countryCode,
        tone: org.id === orgActive ? 'blue' : org.type === 'COOPERATIVE' ? 'green' : 'amber',
        isHub: org.id === orgActive,
        onPress: () => router.push('/organization/profile'),
      })),
    [items, orgActive],
  );
  const pistesOffres: MobileHorizonTrack[] = useMemo(
    () =>
      offres.slice(0, 4).map((offre) => {
        const id = String(offre.id ?? '');
        const statut = String(offre.status ?? 'DRAFT');
        return {
          id,
          code: `OFF-${id.slice(0, 6).toUpperCase()}`,
          subtitle: `${formatNumber(Number(offre.totalQuantityKg ?? 0), locale)} kg`,
          statusLabel: statut === 'CONFIRMED' ? t('ui.confirmee') : statut === 'CANCELLED' ? t('ui.annulee') : t('ui.brouillon'),
          tone: statut === 'CONFIRMED' ? 'green' : statut === 'CANCELLED' ? 'red' : 'amber',
          leftCode: t('ui.trackCodeMembers'),
          rightCode: t('ui.trackCodeMarket'),
          progressPct: statut === 'CONFIRMED' ? 100 : 55,
          icon: 'layers-outline',
        };
      }),
    [offres, locale, t],
  );

  const tracks: MobileHorizonTrack[] = useMemo(
    () =>
      items.map((org) => ({
        id: org.id,
        code: org.name,
        subtitle: org.countryCode,
        statusLabel: org.type,
        tone: org.type === 'COOPERATIVE' ? 'green' : 'blue',
        leftCode: org.countryCode,
        rightCode: org.type.slice(0, 7),
        progressPct: 100,
        icon: 'business-outline',
        onPress: () => router.push(`/organization/${org.id}` as never),
      })),
    [items],
  );

  // Volumes consolidés par culture (membres ayant consenti à la portée « productions »).
  const filieres: MobileHorizonTrack[] = useMemo(
    () =>
      byCrop.slice(0, 6).map((row) => ({
        id: row.cropId,
        code: row.crop,
        subtitle: `${formatNumber(Number(row.quantityKg) || 0, locale)} kg`,
        statusLabel: `${formatNumber(row.records, locale)}`,
        tone: 'green',
        leftCode: t('ui.membres'),
        rightCode: 'kg',
        progressPct: totalCoopKg > 0 ? Math.round(((Number(row.quantityKg) || 0) / totalCoopKg) * 100) : 0,
        icon: 'leaf-outline',
        onPress: () => router.push('/organization/production-summary'),
      })),
    [byCrop, totalCoopKg, locale, t],
  );

  const chargement = query.isLoading || (coop.isLoading && !coop.isError);

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader
        title={t('ui.monOrganisation')}
        subtitle={t('ui.structuresCooperativesEtGouvernance')}
        ctaLabel={t('ui.creer')}
        onCtaPress={() => router.push('/organization/create')}
      />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.monOrganisation')} icon="business-outline">
          <View style={{ marginBottom: SPACING.sm }}><Button label="Messages" variant="outline" onPress={() => router.push('/messages' as never)} /></View>
          {chargement ? (
            <LoadingState count={2} height={110} />
          ) : query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title={t('ui.aucuneOrganisation')}
              description={t('ui.creezUneOrganisationOuRejoignezUne')}
              icon="business-outline"
              action={{ label: t('ui.creerUneOrganisation'), onPress: () => router.push('/organization/create') }}
            />
          ) : (
            <View style={styles.stack}>
              {items.length > 1 ? (
                <View style={styles.choixOrg}>
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.organisationsRattacheesAVotreCompte', { length: items.length })}</Text>
                  <View style={styles.choixOrgLigne}>
                    {items.map((org) => (
                      <Button
                        key={org.id}
                        size="sm"
                        variant={org.id === orgActive ? 'primary' : 'outline'}
                        label={`${org.name} (${org.countryCode})`}
                        onPress={() => changerOrganisation(org.id)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              {coop.data ? (
                <>
                  <MobileHorizonOverviewCard
                    title={t('ui.cooperative_442a4', { coopName: coop.data.organization?.name ?? t('ui.cooperativeActive') })}
                    items={[
                      {
                        id: 'members',
                        label: t('ui.membresRattaches'),
                        value: formatNumber(totalMembers, locale),
                        subtitle: t('ui.avecPartageParcellaireActif', { consentedMembers: formatNumber(consentedMembers, locale) }),
                        badge: `${pct}% ${t('ui.kpiSubConsented')}`,
                        tone: 'green',
                        icon: 'people-outline',
                        onPress: () => router.push('/organization/members'),
                      },
                      {
                        id: 'plots',
                        label: t('ui.surfaceSousConsentement'),
                        value: `${formatNumber(totalAreaHa, locale, 2)} ha`,
                        subtitle: t('ui.parcelleSConsolideeS', { plotsCount: formatNumber(plotsCount, locale) }),
                        badge: t('ui.coop03'),
                        tone: 'blue',
                        icon: 'map-outline',
                        onPress: () => router.push('/organization/overview'),
                      },
                      {
                        id: 'volume',
                        label: t('ui.volumesConsolides'),
                        value: `${formatNumber(totalCoopKg, locale)} kg`,
                        subtitle: t('ui.filiereSDeclareeS', { length: formatNumber(byCrop.length, locale) }),
                        tone: 'amber',
                        icon: 'cube-outline',
                        onPress: () => router.push('/organization/production-summary'),
                      },
                      {
                        id: 'orgs',
                        label: t('ui.structuresGouvernance'),
                        value: formatNumber(items.length, locale),
                        subtitle: coop.data.province ?? coop.data.territory ?? t('ui.perimetreMultiOrganisations'),
                        badge: t('ui.cooperative'),
                        tone: 'green',
                        icon: 'shield-checkmark-outline',
                        onPress: () => router.push('/organization/profile'),
                      },
                    ]}
                  />

                  {overview.isError ? (
                    <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
                  ) : null}

                  <MobileHorizonTrackCard
                    title={t('ui.volumesConsolides')}
                    items={filieres}
                    emptyMessage={t('ui.perimetreLimiteAuxMembresAyantConsenti')}
                  />

                  <MobileHorizonDonutCard
                    title={t('ui.perimetreDeConsentement')}
                    totalValue={formatNumber(totalMembers, locale)}
                    totalLabel={t('ui.membres')}
                    segments={[
                      { label: t('ui.partageActif'), value: consentedMembers, tone: 'green' },
                      { label: t('ui.sansPartageParcelle'), value: Math.max(0, totalMembers - consentedMembers), tone: 'amber' },
                      { label: t('ui.filieresSuivies'), value: byCrop.length, tone: 'blue' },
                    ]}
                  />

                  <MobileHorizonAreaCard
                    title={t('ui.adhesionsDesMembresParMois')}
                    seriesLabel={t('ui.membres')}
                    points={adhesions}
                    emptyMessage={t('ui.aucuneAdhesionHorodateePourLeMoment')}
                  />

                  <MobileHorizonOverviewCard
                    title={t('ui.consolidationCooperative')}
                    items={[
                      { id: 'q-membres', label: t('ui.membresInscrits'), value: formatNumber(totalMembers, locale), subtitle: t('ui.membres'), tone: 'green', icon: 'people-outline', onPress: () => router.push('/organization/members') },
                      { id: 'q-consent', label: t('ui.consentementsParcelles'), value: formatNumber(consentedMembers, locale), subtitle: `${pct}%`, tone: 'blue', icon: 'map-outline', onPress: () => router.push('/organization/overview') },
                      { id: 'q-cultures', label: t('ui.culturesConsolidees'), value: formatNumber(byCrop.length, locale), subtitle: `${formatNumber(totalCoopKg, locale)} kg`, tone: 'amber', icon: 'leaf-outline', onPress: () => router.push('/organization/production-summary') },
                      { id: 'q-offres', label: t('ui.offresGroupees'), value: formatNumber(offres.length, locale), subtitle: t('ui.collecte'), tone: 'neutral', icon: 'layers-outline' },
                    ]}
                  />

                  <MobileHorizonTrackCard
                    title={t('ui.offresGroupees')}
                    items={pistesOffres}
                    emptyMessage={t('ui.aucuneVenteGroupeeEnregistree')}
                  />
                </>
              ) : (
                <MobileHorizonOverviewCard
                  title={t('ui.vueDEnsembleDesStructures')}
                  items={[
                    {
                      id: 'total',
                      label: t('ui.organisations'),
                      value: formatNumber(items.length, locale),
                      subtitle: t('ui.rattacheesAVotreSession'),
                      badge: t('ui.actives'),
                      tone: 'green',
                      icon: 'business-outline',
                      onPress: () => router.push('/organization/overview'),
                    },
                    {
                      id: 'coop',
                      label: t('ui.cooperatives'),
                      value: formatNumber(coops.length, locale),
                      subtitle: t('ui.collecteVentesGroupees'),
                      badge: t('ui.coop03'),
                      tone: 'blue',
                      icon: 'people-outline',
                      onPress: () => router.push('/organization/members'),
                    },
                    {
                      id: 'comp',
                      label: t('ui.entreprises'),
                      value: formatNumber(companies.length, locale),
                      subtitle: t('ui.exploitationsStructurees'),
                      tone: 'amber',
                      icon: 'briefcase-outline',
                      onPress: () => router.push('/organization/farms'),
                    },
                    {
                      id: 'verif',
                      label: t('ui.gouvernance'),
                      value: t('ui.kpiValueSteering'),
                      subtitle: t('ui.membresOffresCommandes'),
                      badge: t('ui.ouvrir'),
                      tone: 'green',
                      icon: 'shield-checkmark-outline',
                      onPress: () => router.push('/organization/overview'),
                    },
                  ]}
                />
              )}

              <MobileHorizonTrackCard title={t('ui.structuresRattachees')} items={tracks} />

              <MobileHorizonGeoCard
                title={t('ui.implantationDesStructures')}
                markers={marqueurs}
                emptyMessage={t('ui.aucuneOrganisationRattachee')}
                legend={[
                  { label: t('ui.structureActive'), tone: 'blue', count: orgActive && items.some((o) => o.id === orgActive) ? 1 : 0 },
                  { label: t('ui.cooperatives'), tone: 'green', count: coops.length },
                  { label: t('ui.autresStructures'), tone: 'amber', count: items.length - coops.length },
                  { label: t('ui.offresGroupees'), tone: 'neutral', count: offres.length },
                ]}
              />

              {!coop.data ? (
                <MobileHorizonDonutCard
                  title={t('ui.typologieDesStructures')}
                  totalValue={formatNumber(items.length, locale)}
                  totalLabel={t('ui.organisations')}
                  segments={[
                    { label: t('ui.cooperatives'), value: coops.length, tone: 'green' },
                    { label: t('ui.entreprises'), value: companies.length, tone: 'blue' },
                    {
                      label: t('ui.autres'),
                      value: Math.max(0, items.length - coops.length - companies.length),
                      tone: 'amber',
                    },
                  ]}
                />
              ) : null}
            </View>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  choixOrg: { gap: SPACING.xs },
  choixOrgLigne: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  stack: { gap: SPACING.md },
});
