import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';

import { FarmerHeader } from '@/components/farmer/FarmerHeader';
import { EnAttenteDEnvoi } from '@/components/app/EnAttenteDEnvoi';
import { AuthGate, Button, Card, Chip, EmptyState, ErrorState, LoadingState, PressableCard, Reveal, Screen, Section, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { plotApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

export default function FarmerPlots() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const { farmId: farmIdParam } = useLocalSearchParams<{ farmId?: string | string[] }>();
  const farmId = Array.isArray(farmIdParam) ? farmIdParam[0] : farmIdParam;
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const listParams = { limit: 100, ...(farmId ? { farmId } : {}) };
  const query = useQuery({
    queryKey: queryKeys.plots.list(listParams),
    queryFn: () => plotApi.list(listParams).then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const items = query.data ?? [];
  return (
    <Screen background={COLORS.naturalWhite}>
      <FarmerHeader title={t('ui.mesParcelles')} subtitle={t('ui.parcellesRattacheesAVosExploitations')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.parcelles')} icon="map-outline">
          <Button label={t('ui.nouvelleParcelle')} icon="add-outline" onPress={() => router.push('/farmer/plots/create')} style={styles.mb} />
          <EnAttenteDEnvoi url="/plots" />
          {query.isLoading ? <LoadingState count={3} height={90} /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : items.length === 0 ? <EmptyState title={t('ui.aucuneParcelle')} description={t('ui.creezVotrePremiereParcelle')} icon="map-outline" /> : (
            <View style={styles.list}>
              {items.map((plot, index) => (
                <Reveal key={plot.id} index={index} variant="up">
                  <PressableCard onPress={() => router.push(`/farmer/plots/${plot.id}`)}>
                    <View style={styles.row}>
                      <View style={styles.rowBody}>
                        <Text preset="bodyMedium">{plot.name}</Text>
                        <Text preset="caption" color={COLORS.slateGray}>{plot.areaHa !== null ? `${plot.areaHa} ha` : '—'}</Text>
                      </View>
                      <Chip label={plot.status} tone={plot.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm" />
                    </View>
                  </PressableCard>
                </Reveal>
              ))}
            </View>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}
const styles = StyleSheet.create({ section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md }, mb: { marginBottom: SPACING.sm }, list: { gap: SPACING.sm }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, rowBody: { flex: 1, gap: 2 } });
