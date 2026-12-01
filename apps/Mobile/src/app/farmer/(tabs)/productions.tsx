import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';

import { FarmerHeader } from '@/components/farmer/FarmerHeader';
import { EnAttenteDEnvoi } from '@/components/app/EnAttenteDEnvoi';
import {
  Button,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  ErrorState,
  FilterChip,
  Input,
  LoadingState,
  ProvenanceTag,
  Reveal,
  Screen,
  Section,
  Text,
  TextArea,
} from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatDate, formatNumber } from '@/lib/format';
import { DURATION } from '@/theme/motion';
import { farmApi, plotApi, productionApi, referenceApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { ENREGISTRE_HORS_LIGNE, ecrireOuMettreEnFile } from '@/services/ecrituresHorsLigne';
import { COLORS, TINTS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

/**
 * Productions (PROD-01 → PROD-04) : campagnes de récolte déclarées.
 *
 * Les quantités sont saisies dans l'unité locale du producteur ; la conversion
 * en kg vient du référentiel d'unités du backend. Si l'unité n'est pas
 * convertible, la valeur reste telle quelle et n'entre dans aucun total.
 */
export default function Productions() {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [farmId, setFarmId] = useState<string | null>(null);
  const [plotId, setPlotId] = useState<string | null>(null);
  const [cropId, setCropId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('SAC_50KG');
  const [harvestedAt, setHarvestedAt] = useState('');
  const [quality, setQuality] = useState('');
  const [lossesQuantity, setLossesQuantity] = useState('');
  const [observations, setObservations] = useState('');
  const [createdLotCode, setCreatedLotCode] = useState('');
  const [yieldPerHa, setYieldPerHa] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);

  const productions = useQuery({
    queryKey: queryKeys.productions.list({}),
    queryFn: () => productionApi.list({ limit: 50 }).then((result) => result.data),
  });
  const productionToEdit = useQuery({
    queryKey: ['productions', 'edit', editingId],
    queryFn: () => productionApi.get(editingId ?? '').then((result) => result.data),
    enabled: Boolean(editingId),
    retry: false,
  });
  const stats = useQuery({
    queryKey: [...queryKeys.productions.all, 'stats', 'crop'],
    queryFn: () => productionApi.stats({ groupBy: 'crop' }).then((result) => result.data),
  });
  const farms = useQuery({
    queryKey: queryKeys.farms.list({}),
    queryFn: () => farmApi.list({ limit: 50 }).then((result) => result.data),
  });
  const plots = useQuery({
    queryKey: queryKeys.plots.list({}),
    queryFn: () => plotApi.list({ limit: 50 }).then((result) => result.data),
  });
  const crops = useQuery({
    queryKey: queryKeys.crops.all,
    queryFn: () => referenceApi.crops().then((result) => result.data),
  });

  useEffect(() => {
    const production = productionToEdit.data;
    if (!production) return;
    setFarmId(production.farmId);
    setPlotId(production.plotId);
    setCropId(production.cropId);
    setQuantity(String(production.quantity));
    setUnit(production.unit);
    setHarvestedAt(production.harvestedAt.slice(0, 10));
    setQuality(production.quality ?? '');
    setLossesQuantity(production.lossesQuantity === null || production.lossesQuantity === undefined ? '' : String(production.lossesQuantity));
    setObservations(production.observations ?? '');
    setCreatedLotCode(production.lotCode ?? '');
    setYieldPerHa(production.yieldPerHa ?? null);
  }, [productionToEdit.data]);

  const selectedFarm = farmId ?? farms.data?.[0]?.id ?? null;
  const items = productions.data ?? [];
  const farmPlots = (plots.data ?? []).filter((plot) => !selectedFarm || plot.farmId === selectedFarm);

  const create = useMutation({
    mutationFn: () => {
      if (!selectedFarm) throw new Error(t('ui.selectionnezUneExploitation'));
      if (!cropId) throw new Error(t('ui.selectionnezUneCulture'));
      const quantityValue = Number(quantity.replace(/[^\d,.]/g, '').replace(',', '.'));
      if (!Number.isFinite(quantityValue) || quantityValue <= 0) {
        throw new Error(t('ui.indiquezUneQuantitePositive'));
      }
      if (!harvestedAt.trim()) throw new Error(t('ui.indiquezLaDateDeRecolte'));

      // Hors ligne : la récolte est gardée sur le téléphone et envoyée au retour du réseau.
      return ecrireOuMettreEnFile<{ production?: { lotCode?: string }; computed?: { yieldPerHa?: number | null }; conversion?: { message?: string | null } }>({
        methode: 'POST',
        url: '/productions',
        corps: {
          farmId: selectedFarm,
          plotId: plotId ?? undefined,
          cropId,
          quantity: quantityValue,
          unit,
          harvestDate: harvestedAt.trim(),
          qualityGrade: quality || undefined,
          lossesQuantity: lossesQuantity ? Number(lossesQuantity) : undefined,
          observations: observations.trim() || undefined,
        },
        libelle: `${t('ui.productionEnregistree')} — ${quantityValue} ${unit}`,
        invalider: [queryKeys.productions.all as unknown as string[], queryKeys.me as unknown as string[]],
      });
    },
    onSuccess: (result) => {
      setCreating(false);
      setError(null);
      if (result.enFile) {
        setNotice(ENREGISTRE_HORS_LIGNE);
        setYieldPerHa(null);
        return;
      }
      setCreatedLotCode(result.data.production?.lotCode ?? '');
      const selectedPlot = farmPlots.find((plot) => plot.id === plotId);
      setYieldPerHa(result.data?.computed?.yieldPerHa ?? (
        selectedPlot?.areaHa && selectedPlot.areaHa > 0
          ? Number(quantity.replace(/[^\d,.]/g, '').replace(',', '.')) / selectedPlot.areaHa
          : null
      ));
      setNotice(result.data.conversion?.message ?? t('ui.productionEnregistree'));
      setQuantity('');
      setHarvestedAt('');
      setQuality('');
      setLossesQuantity('');
      setObservations('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.productions.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
    onError: (caught) => setError(caught),
  });

  const update = useMutation({
    mutationFn: () => {
      if (!editingId || !productionToEdit.data) throw new Error('Sélectionnez une récolte que vous avez déclarée.');
      if (!selectedFarm) throw new Error(t('ui.selectionnezUneExploitation'));
      if (!cropId) throw new Error(t('ui.selectionnezUneCulture'));
      const quantityValue = Number(quantity.replace(/[^\d,.]/g, '').replace(',', '.'));
      if (!Number.isFinite(quantityValue) || quantityValue <= 0) throw new Error(t('ui.indiquezUneQuantitePositive'));
      if (!harvestedAt.trim()) throw new Error(t('ui.indiquezLaDateDeRecolte'));

      return ecrireOuMettreEnFile({
        methode: 'PATCH',
        url: `/productions/${editingId}`,
        corps: {
          farmId: selectedFarm,
          plotId: plotId ?? null,
          cropId,
          quantity: quantityValue,
          unit,
          harvestDate: harvestedAt.trim(),
          qualityGrade: quality || undefined,
          lossesQuantity: lossesQuantity ? Number(lossesQuantity) : undefined,
          observations: observations.trim() || undefined,
        },
        libelle: `Modification de récolte — ${quantityValue} ${unit}`,
        invalider: [queryKeys.productions.all as unknown as string[], queryKeys.me as unknown as string[]],
        garde: { url: `/productions/${editingId}`, base: productionToEdit.data },
      });
    },
    onSuccess: (result) => {
      setCreating(false);
      setEditingId(null);
      setError(null);
      setNotice(result.enFile ? ENREGISTRE_HORS_LIGNE : 'Modifications de la récolte enregistrées.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.productions.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
    onError: (caught) => setError(caught),
  });

  const closeForm = () => {
    setCreating(false);
    setEditingId(null);
    setError(null);
  };
  const editProduction = (id: string) => {
    setEditingId(id);
    setCreating(true);
    setError(null);
  };

  return (
    <Screen background={COLORS.naturalWhite}>
      <FarmerHeader title={t('farmer.productions')} subtitle={t('ui.vosRecoltesDeclareesParSaisonEt')} />

      <Section bare contentStyle={styles.section}>
        <EnAttenteDEnvoi url="/productions" />
        <View style={styles.toolbar}>
          <Button
            label={creating ? t('common.close') : t('ui.declarerUneRecolte')}
            onPress={() => {
              if (creating) closeForm();
              else { setEditingId(null); setCreating(true); }
            }}
            variant={creating ? 'ghost' : 'primary'}
            size="sm"
            icon={creating ? 'close' : 'add'}
          />
        </View>

        {stats.data ? (
          <Card tone="ink" style={styles.stats}>
            <Text preset="overline" color={COLORS.gold}>{t('ui.cumulDeclare')}</Text>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text preset="numeric" color={COLORS.pureWhite}>
                  {formatNumber(stats.data.totals.records, locale)}
                </Text>
                <Text preset="caption" color="rgba(246, 247, 242, 0.65)">{t('ui.recoltes_799f7')}</Text>
              </View>
              <View style={styles.stat}>
                <Text preset="numeric" color={COLORS.pureWhite}>
                  {formatNumber(stats.data.totals.quantityKg, locale, 0)} kg
                </Text>
                <Text preset="caption" color="rgba(246, 247, 242, 0.65)">{t('ui.unitesConverties')}</Text>
              </View>
              {stats.data.totals.recordsWithoutKg > 0 ? (
                <View style={styles.stat}>
                  <Text preset="numeric" color={COLORS.gold}>
                    {formatNumber(stats.data.totals.recordsWithoutKg, locale)}
                  </Text>
                  <Text preset="caption" color="rgba(246, 247, 242, 0.65)">{t('ui.nonConverties')}</Text>
                </View>
              ) : null}
            </View>
            <Text preset="caption" color="rgba(246, 247, 242, 0.6)" style={styles.lineHeight}>{t('ui.lesUnitesLocalesNonConvertiblesEn')}</Text>
          </Card>
        ) : null}

        {notice ? (
          <Card tone="pale" style={styles.notice}>
            <Ionicons name="information-circle-outline" size={16} color={COLORS.success} />
            <Text preset="caption" color={COLORS.textPrimary} style={styles.noticeText}>
              {notice}
            </Text>
          </Card>
        ) : null}

        {creating ? (
          <Animated.View entering={FadeInDown.duration(DURATION.slow)} exiting={FadeOutUp.duration(DURATION.fast)}>
            <Card tone="white" style={styles.form}>
              <Text preset="h3" color={COLORS.textPrimary}>{editingId ? 'Modifier la récolte' : t('ui.declarerUneRecolte')}</Text>
              {editingId && productionToEdit.isLoading ? <LoadingState count={2} height={70} /> : null}
              {editingId && productionToEdit.isError ? <ErrorState error={productionToEdit.error} onRetry={() => void productionToEdit.refetch()} /> : null}
              {editingId && !productionToEdit.data && !productionToEdit.isLoading && !productionToEdit.isError ? (
                <Text preset="caption" color={COLORS.slateGray}>Cette récolte n’est pas accessible pour modification.</Text>
              ) : null}
              <View style={styles.block}>
                <Text preset="caption" color={COLORS.textPrimary}>{t('ui.exploitation_3097d')} *</Text>
                {(farms.data ?? []).length === 0 ? (
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.creezDAbordUneExploitation')}</Text>
                ) : (
                  <ChipRow>
                    {(farms.data ?? []).slice(0, 8).map((farm) => (
                      <FilterChip
                        key={farm.id}
                        label={farm.name}
                        active={selectedFarm === farm.id}
                        onPress={() => {
                          setFarmId(farm.id);
                          setPlotId(null);
                        }}
                      />
                    ))}
                  </ChipRow>
                )}
              </View>

              <View style={styles.block}>
                <Text preset="caption" color={COLORS.textPrimary}>{t('ui.parcelle')}{' '}<Text preset="caption" color={COLORS.slateGray}>{t('ui.facultatif')}</Text>
                </Text>
                {farmPlots.length === 0 ? (
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.aucuneParcelleRattacheeACetteExploitation')}</Text>
                ) : (
                  <ChipRow>
                    {farmPlots.slice(0, 10).map((plot) => (
                      <FilterChip key={plot.id} label={plot.name} active={plotId === plot.id} onPress={() => setPlotId(plot.id === plotId ? null : plot.id)} />
                    ))}
                  </ChipRow>
                )}
              </View>

              <View style={styles.block}>
                <Text preset="caption" color={COLORS.textPrimary}>{t('ui.culture')} *</Text>
                {crops.isLoading ? (
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.chargementDuReferentiel')}</Text>
                ) : crops.isError ? (
                  <ErrorState error={crops.error} onRetry={() => void crops.refetch()} />
                ) : (
                  <ChipRow>
                    {(crops.data ?? []).slice(0, 12).map((crop) => (
                      <FilterChip
                        key={crop.id}
                        label={crop.names?.fr ?? crop.slug}
                        active={cropId === crop.id}
                        onPress={() => setCropId(crop.id)}
                      />
                    ))}
                  </ChipRow>
                )}
              </View>

              <View style={styles.row}>
                <Input label={`${t('ui.quantite')} *`} value={quantity} onChangeText={setQuantity} placeholder="42" icon="scale-outline" keyboardType="decimal-pad" />
                <View style={styles.block}>
                  <Text preset="caption" color={COLORS.textPrimary}>Unité *</Text>
                  <ChipRow>
                    {['KG', 'TONNE', 'SAC_50KG', 'SAC_100KG'].map((value) => (
                      <FilterChip key={value} label={value} active={unit === value} onPress={() => setUnit(value)} />
                    ))}
                  </ChipRow>
                </View>
              </View>
              <Input label={`${t('ui.dateDeRecolte')} *`} value={harvestedAt} onChangeText={setHarvestedAt} placeholder="2026-09-18" icon="calendar-outline" />
              <View style={styles.block}>
                <Text preset="caption" color={COLORS.textPrimary}>{t('ui.qualite')}</Text>
                <ChipRow>
                  {['GRADE_A', 'GRADE_B', 'STANDARD'].map((value) => (
                    <FilterChip key={value} label={value} active={quality === value} onPress={() => setQuality(quality === value ? '' : value)} />
                  ))}
                </ChipRow>
              </View>
              <Input label="Pertes post-récolte" value={lossesQuantity} onChangeText={setLossesQuantity} keyboardType="decimal-pad" optionalLabel={t('common.optional')} />
              <TextArea label="Observations" value={observations} onChangeText={setObservations} minHeight={90} optionalLabel={t('common.optional')} />
              <Input label="Code de lot (généré par l’API)" value={createdLotCode || 'Généré après enregistrement'} editable={false} />
              <Input label="Rendement calculé (quantité / ha)" value={yieldPerHa === null ? 'Calculé si une parcelle est sélectionnée' : String(yieldPerHa)} editable={false} />

              <Text preset="caption" color={COLORS.slateGray} style={styles.lineHeight}>{t('ui.enregistrementSourceDeclareLaConversionEn')}</Text>

              {error ? <ErrorState error={error} showRequestId /> : null}

              <Button
                label={editingId ? 'Enregistrer les modifications' : t('ui.enregistrerLaRecolte')}
                onPress={() => editingId ? update.mutate() : create.mutate()}
                variant="primary"
                fullWidth
                loading={create.isPending || update.isPending}
                disabled={!selectedFarm || !cropId || !harvestedAt.trim() || !quantity.trim()}
              />
            </Card>
          </Animated.View>
        ) : null}

        {productions.isLoading ? (
          <LoadingState count={2} height={110} />
        ) : productions.isError ? (
          <ErrorState error={productions.error} onRetry={() => void productions.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title={t('ui.aucuneRecolte')}
            description={t('ui.declarezUneRecoltePourSuivreVos')}
            icon="leaf-outline"
            action={{ label: t('ui.declarerUneRecolte'), onPress: () => setCreating(true) }}
          />
        ) : (
          <View style={styles.list}>
            {items.map((production, index) => (
              <Reveal key={production.id} index={index} variant="up">
                <Card tone="white" style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardIcon}>
                      <Ionicons name="leaf-outline" size={15} color={COLORS.livingGreen} />
                    </View>
                    <View style={styles.cardTitle}>
                      <Text preset="bodyMedium" color={COLORS.textPrimary} numberOfLines={1}>
                        {production.crop?.names?.fr ?? production.crop?.slug ?? t('ui.culture')}
                      </Text>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.saison_c00d2', { value: production.farm?.name ?? '—', value2: production.plot ? ` · ${production.plot.name}` : '', season: production.season })}</Text>
                      {production.lotCode ? (
                        <Text preset="caption" color={COLORS.slateGray} selectable>{`${t('ui.codeDeLot')} : ${production.lotCode}`}</Text>
                      ) : null}
                    </View>
                    <ProvenanceTag kind={production.source === 'declared' ? 'declared' : 'measured'} />
                  </View>

                  <View style={styles.cardFacts}>
                    <View style={styles.fact}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.quantiteDeclaree')}</Text>
                      <Text preset="bodySm" color={COLORS.textPrimary}>
                        {formatNumber(production.quantity, locale, 1)} {production.unit}
                      </Text>
                    </View>
                    <View style={styles.fact}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.equivalentKg')}</Text>
                      <Text preset="bodySm" color={production.quantityKg === null ? COLORS.slateGray : COLORS.textPrimary}>
                        {production.quantityKg === null ? t('ui.uniteNonConvertible') : `${formatNumber(production.quantityKg, locale, 0)} kg`}
                      </Text>
                    </View>
                    <View style={styles.fact}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.recolte')}</Text>
                      <Text preset="bodySm" color={COLORS.textPrimary}>
                        {formatDate(production.harvestedAt, locale)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardChips}>
                    {production.quality ? <Chip label={t('ui.qualite_da02a', { quality: production.quality })} tone="neutral" size="sm" /> : null}
                    {production.destination ? <Chip label={production.destination} tone="neutral" size="sm" /> : null}
                  </View>
                  {production.canEdit ? (
                    <Button label="Modifier cette récolte" variant="outline" size="sm" onPress={() => editProduction(production.id)} />
                  ) : null}
                </Card>
              </Reveal>
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  lineHeight: { lineHeight: 18 },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end' },
  stats: { gap: SPACING.md },
  statsRow: { flexDirection: 'row', gap: SPACING.xl, flexWrap: 'wrap' },
  stat: { gap: 2 },
  notice: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  noticeText: { flex: 1, lineHeight: 18 },
  form: { gap: SPACING.md },
  block: { gap: SPACING.sm },
  row: { flexDirection: 'row', gap: SPACING.md, flexWrap: 'wrap' },
  list: { gap: SPACING.md },
  card: { gap: SPACING.md },
  cardHeader: { flexDirection: 'row', gap: SPACING.md, alignItems: 'center' },
  cardIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: TINTS.livingGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { flex: 1, gap: 2 },
  cardFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.lg },
  fact: { gap: 2 },
  cardChips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
});
