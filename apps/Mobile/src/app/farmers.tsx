import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { CarteExploitation } from '@/components/public-site/CarteExploitation';
import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import {
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorState,
  FilterChip,
  Input,
  LoadingState,
  Reveal,
  Section,
  Text,
} from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { useCountriesFromMap, usePublicFarms } from '@/hooks/usePublicData';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

const PAGE_SIZE = 12;

/** Annuaire public des producteurs : recherche, filtre par pays, pagination. */
export default function Farmers() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const { width } = useWindowDimensions();
  const colonnes = width >= 1000 ? 3 : width >= 640 ? 2 : 1;

  const [search, setSearch] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const { data, isLoading, isError, error, refetch, isFetching } = usePublicFarms({
    limit,
    search: search.trim() || undefined,
    countryCode: country ?? undefined,
  });

  const { entries } = useCountriesFromMap({ limit: 300 });

  const farms = data?.items ?? [];
  const total = data?.meta?.total ?? 0;
  const countries = useMemo(() => entries.map(([code]) => code).slice(0, 8), [entries]);

  return (
    <PublicShell active="farmers">
      {/* Hero officiel des pages publiques (parité Web /public/farmers). */}
      <PageHeader compact eyebrow={t('ui.annuaireSurtitre')} title={t('ui.annuaireTitre')} subtitle={t('ui.annuaireSousTitre')}>
        <Pressable accessibilityRole="link" onPress={() => router.push('/accueil' as never)} style={styles.retourHero}>
          <Text preset="bodyMedium" color="#ffffff">{t('ui.actuRetourALAccueil')}</Text>
        </Pressable>
      </PageHeader>

      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <Reveal variant="up">
          <View style={styles.filters}>
            <Input
              label={t('common.search')}
              value={search}
              onChangeText={setSearch}
              placeholder={t('ui.nomDeLExploitation')}
              icon="search-outline"
              autoCorrect={false}
            />
            {countries.length > 0 ? (
              <ChipRow>
                <FilterChip label={t('ui.tousLesPays')} active={country === null} onPress={() => setCountry(null)} />
                {countries.map((code) => (
                  <FilterChip
                    key={code}
                    label={code}
                    active={country === code}
                    onPress={() => setCountry(country === code ? null : code)}
                  />
                ))}
              </ChipRow>
            ) : null}
          </View>
        </Reveal>

        {isLoading ? (
          <LoadingState count={3} height={170} />
        ) : isError ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : farms.length === 0 ? (
          <EmptyState
            title={t('ui.aucunProfilNeCorrespond')}
            description={t('ui.modifiezLaRechercheOuLeFiltre')}
            icon="search-outline"
          />
        ) : (
          <>
            <View style={styles.grid}>
              {farms.map((farm, index) => (
                <Reveal key={farm.slug} index={index % 3} variant="up" style={[styles.item, { width: `${100 / colonnes}%` }]}>
                  <CarteExploitation farm={farm} />
                </Reveal>
              ))}
            </View>

            <Card tone="paper" style={styles.pager}>
              <View style={styles.pagerText}>
                <Ionicons name="layers-outline" size={15} color={COLORS.slateGray} />
                <Text preset="caption" color={COLORS.slateGray}>{t('ui.affichesSurProfilsPublics', { length: formatNumber(farms.length, locale), total: formatNumber(total, locale) })}{isFetching ? t('ui.miseAJour_1368b') : ''}
                </Text>
              </View>
              {farms.length < total ? (
                <Button
                  label={t('ui.chargerPlus')}
                  onPress={() => setLimit((value) => value + PAGE_SIZE)}
                  variant="outline"
                  size="sm"
                  icon="add"
                />
              ) : null}
            </Card>
          </>
        )}
      </Section>
    </PublicShell>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 40, paddingBottom: 56, gap: SPACING.xl },
  filters: { gap: SPACING.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -SPACING.sm },
  item: { paddingHorizontal: SPACING.sm, paddingBottom: SPACING.lg },
  retourHero: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 999,
  },
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    flexWrap: 'wrap',
  },
  pagerText: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
