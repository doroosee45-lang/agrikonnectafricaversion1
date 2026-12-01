import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, ChipRow, ErrorState, FilterChip, Input, LoadingState, Screen, Section, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { cropApi, referenceApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

const CATEGORIES = ['CEREALES', 'TUBERCULES', 'LEGUMINEUSES', 'MARAICHAGE', 'PERENNES'] as const;

export default function AdminCrops() {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const [editingId, setEditingId] = useState('');
  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [botanicalFamily, setBotanicalFamily] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('CEREALES');
  const [cycleDurationDays, setCycleDurationDays] = useState('');
  const [waterNeeds, setWaterNeeds] = useState('');
  const [soilPreferences, setSoilPreferences] = useState('');
  const [referenceYield, setReferenceYield] = useState('');
  const [scientificSource, setScientificSource] = useState('');
  const [error, setError] = useState<unknown>(null);
  const query = useQuery({
    queryKey: queryKeys.crops.all,
    queryFn: () => referenceApi.crops({}).then((result) => result.data),
    enabled: isAuthenticated,
    retry: false,
  });

  const reset = () => {
    setEditingId('');
    setCommonName('');
    setScientificName('');
    setBotanicalFamily('');
    setCategory('CEREALES');
    setCycleDurationDays('');
    setWaterNeeds('');
    setSoilPreferences('');
    setReferenceYield('');
    setScientificSource('');
    setError(null);
  };
  const payload = () => ({
    commonName: commonName.trim(),
    scientificName: scientificName.trim() || undefined,
    botanicalFamily: botanicalFamily.trim() || undefined,
    category,
    cycleDurationDays: cycleDurationDays ? Number(cycleDurationDays) : undefined,
    waterNeeds: waterNeeds.trim() || undefined,
    soilPreferences: soilPreferences.trim() || undefined,
    referenceYield: referenceYield ? Number(referenceYield) : undefined,
    scientificSource: scientificSource.trim() || undefined,
  });
  const save = useMutation({
    mutationFn: () => editingId ? cropApi.update(editingId, payload()) : cropApi.create(payload()),
    onSuccess: async () => {
      reset();
      await queryClient.invalidateQueries({ queryKey: queryKeys.crops.all });
    },
    onError: setError,
  });

  const items = query.data ?? [];
  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={t('ui.cultures')} subtitle={t('ui.referentielDesCultures')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.cultures')} icon="leaf-outline">
          <Card tone="white" style={styles.form}>
            <Text preset="h3">{editingId ? 'Modifier une culture' : 'Ajouter une culture'}</Text>
            <Input label="Nom commun *" value={commonName} onChangeText={setCommonName} />
            <Input label="Nom scientifique" value={scientificName} onChangeText={setScientificName} optionalLabel="Optionnel" />
            <Input label="Famille botanique" value={botanicalFamily} onChangeText={setBotanicalFamily} optionalLabel="Optionnel" />
            <View style={styles.block}>
              <Text preset="caption" color={COLORS.textPrimary}>Catégorie *</Text>
              <ChipRow>
                {CATEGORIES.map((item) => <FilterChip key={item} label={item} active={category === item} onPress={() => setCategory(item)} />)}
              </ChipRow>
            </View>
            <Input label="Durée du cycle (jours)" value={cycleDurationDays} onChangeText={setCycleDurationDays} keyboardType="number-pad" optionalLabel="Optionnel" />
            <Input label="Besoins en eau" value={waterNeeds} onChangeText={setWaterNeeds} optionalLabel="Optionnel" />
            <Input label="Préférences pédologiques" value={soilPreferences} onChangeText={setSoilPreferences} optionalLabel="Optionnel" />
            <Input label="Rendement de référence" value={referenceYield} onChangeText={setReferenceYield} keyboardType="decimal-pad" optionalLabel="Optionnel" />
            <Input label="Source scientifique" value={scientificSource} onChangeText={setScientificSource} autoCapitalize="none" optionalLabel="Optionnel" />
            {error ? <ErrorState error={error} showRequestId /> : null}
            <View style={styles.row}>
              <Button label={editingId ? 'Enregistrer la culture' : 'Ajouter la culture'} onPress={() => save.mutate()} loading={save.isPending} disabled={!commonName.trim()} />
              {editingId ? <Button label="Annuler" variant="outline" onPress={reset} /> : null}
            </View>
          </Card>
          {query.isLoading ? <LoadingState count={4} height={80} /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : items.length === 0 ? <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.leReferentielEstVide')}</Text> : (
            <View style={styles.list}>
              {items.map((crop) => (
                <Card key={crop.id} tone="white" style={styles.item}>
                  <View style={styles.itemText}>
                    <Text preset="bodyMedium">{crop.commonName ?? crop.names?.[locale] ?? crop.slug}</Text>
                    <Text preset="caption" color={COLORS.slateGray}>{crop.scientificName ?? crop.category} · {crop.category}</Text>
                  </View>
                  <Button label="Modifier" variant="outline" size="sm" onPress={() => {
                    setEditingId(crop.id);
                    setCommonName(crop.commonName ?? crop.names?.fr ?? '');
                    setScientificName(crop.scientificName ?? '');
                    setBotanicalFamily(crop.botanicalFamily ?? '');
                    setCategory(CATEGORIES.includes(crop.category as (typeof CATEGORIES)[number]) ? crop.category as (typeof CATEGORIES)[number] : 'CEREALES');
                    setCycleDurationDays(crop.cycleDurationDays ? String(crop.cycleDurationDays) : '');
                    setWaterNeeds(crop.waterNeeds ?? '');
                    setSoilPreferences(crop.soilPreferences ?? '');
                    setReferenceYield(crop.referenceYield ? String(crop.referenceYield) : '');
                    setScientificSource(crop.scientificSource ?? '');
                    setError(null);
                  }} />
                </Card>
              ))}
            </View>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  form: { gap: SPACING.md },
  block: { gap: SPACING.sm },
  row: { flexDirection: 'row', gap: SPACING.sm, flexWrap: 'wrap' },
  list: { gap: SPACING.sm },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md },
  itemText: { flex: 1, gap: 3 },
});
