import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useLocalSearchParams } from 'expo-router';

import { FarmerHeader } from '@/components/farmer/FarmerHeader';
import { useEnAttente } from '@/components/app/EnAttenteDEnvoi';
import { AuthGate, Button, Card, ChipRow, ErrorState, FilterChip, Input, LoadingState, Screen, Section, Text, TextArea } from '@/components/ui';
import { farmApi, plotApi, referenceApi } from '@/services/api/endpoints';
import { ENREGISTRE_HORS_LIGNE, ecrireOuMettreEnFile } from '@/services/ecrituresHorsLigne';
import { queryKeys } from '@/services/query';
import { lireGeometrie } from '@/lib/validation-client';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

type PlotCreateResponse = { plot?: { code?: string }; computed?: { calculatedAreaHa?: number | null } };
type PlotUpdateResponse = { id?: string; code?: string; areaHa?: number | null; version?: number };

export default function FarmerPlotCreate() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id;
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const plot = useQuery({
    queryKey: queryKeys.plots.one(id ?? ''),
    queryFn: () => plotApi.get(id ?? '').then((result) => result.data),
    enabled: isAuthenticated && Boolean(id),
    retry: false,
  });
  const [farmId, setFarmId] = useState('');
  const [name, setName] = useState('');
  const [geometry, setGeometry] = useState('');
  const [soilType, setSoilType] = useState('');
  const [currentCropId, setCurrentCropId] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [calculatedAreaHa, setCalculatedAreaHa] = useState<number | null>(null);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState<unknown>(null);

  // Exploitations saisies hors ligne : sans identifiant serveur tant qu'elles ne sont pas envoyées.
  const fermesEnAttente = useEnAttente('/farms').filter((e) => !e.refusDefinitif);
  // Exploitations depuis le cache (disponibles hors ligne) : plus d'identifiant à taper.
  const exploitations = useQuery({
    queryKey: queryKeys.farms.list({ limit: 100 }),
    queryFn: () => farmApi.list({ limit: 100 }).then((r) => r.data),
  });
  const cultures = useQuery({
    queryKey: queryKeys.crops.all,
    queryFn: () => referenceApi.crops().then((result) => result.data),
  });
  useEffect(() => {
    if (!plot.data) return;
    setFarmId(plot.data.farmId);
    setName(plot.data.name);
    setGeometry(JSON.stringify(plot.data.geometry, null, 2));
    setSoilType(plot.data.soilType ?? '');
    setCurrentCropId(plot.data.currentCropId ?? '');
    setStatus(plot.data.status);
    setDescription(plot.data.description ?? '');
    setCode(plot.data.code ?? '');
    setCalculatedAreaHa(plot.data.areaHa);
  }, [plot.data]);

  const create = useMutation({
    mutationFn: () =>
      ecrireOuMettreEnFile<PlotCreateResponse | PlotUpdateResponse>({
        methode: id ? 'PATCH' : 'POST',
        url: id ? `/plots/${id}` : '/plots',
        corps: {
          farmId: farmId.trim(),
          name: name.trim(),
          // Audit WM-F6 — GeoJSON borné (≤ 2 000 sommets/anneau, ≤ 10 anneaux) avant envoi ou mise en file.
          geometry: lireGeometrie(geometry),
          soilType: soilType || undefined,
          currentCropId: currentCropId || undefined,
          status,
          description: description.trim() || undefined,
          ...(id && plot.data ? { version: plot.data.version } : {}),
        },
        libelle: `${id ? 'Modification de la parcelle' : t('ui.nouvelleParcelle')} « ${name.trim()} »`,
        invalider: [queryKeys.plots.all as unknown as string[], queryKeys.me as unknown as string[]],
        ...(id ? { garde: { url: `/plots/${id}`, base: plot.data } } : {}),
      }),
    onSuccess: async (resultat) => {
      setError(null);
      if (resultat.enFile) {
        Alert.alert(id ? 'Modification de la parcelle' : t('ui.nouvelleParcelle'), ENREGISTRE_HORS_LIGNE);
        setCreated(false);
        return;
      }
      if (id) {
        const refreshed = await plot.refetch();
        setCode(refreshed.data?.code ?? (resultat.data as PlotUpdateResponse).code ?? '');
        setCalculatedAreaHa(refreshed.data?.areaHa ?? (resultat.data as PlotUpdateResponse).areaHa ?? null);
      } else if ('plot' in resultat.data) {
        setCode(resultat.data.plot?.code ?? '');
        setCalculatedAreaHa(resultat.data.computed?.calculatedAreaHa ?? null);
      }
      setCreated(true);
    },
    onError: (caught) => setError(caught),
  });

  return (
    <Screen background={COLORS.naturalWhite}>
      <FarmerHeader title={id ? 'Modifier la parcelle' : t('ui.nouvelleParcelle')} subtitle={t('ui.laLocalisationSaisieEstApproximative')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.nouvelleParcelle')} icon="add-circle-outline">
          {id && plot.isLoading ? <LoadingState count={2} height={100} /> : null}
          {id && plot.isError ? <ErrorState error={plot.error} onRetry={() => void plot.refetch()} /> : null}
          {(!id || plot.data) && !plot.isError ? <Card tone="white">
            <View style={styles.form}>
              {id ? (
                <Input label="Exploitation *" value={plot.data?.farm.name ?? ''} editable={false} />
              ) : (exploitations.data ?? []).length > 0 ? (
                <ChipRow>
                  {(exploitations.data ?? []).map((ferme) => (
                    <FilterChip key={ferme.id} label={ferme.name} active={farmId === ferme.id} onPress={() => setFarmId(ferme.id)} />
                  ))}
                </ChipRow>
              ) : (
                <Input label={t('ui.exploitationId')} value={farmId} onChangeText={setFarmId} />
              )}
              {fermesEnAttente.length > 0 ? (
                <Text preset="caption" color={COLORS.slateGray}>
                  {`En attente d’envoi : ${fermesEnAttente.map((e) => e.libelle).join(', ')}. Ses parcelles pourront être créées dès que l’exploitation sera arrivée sur le serveur.`}
                </Text>
              ) : null}
              <Input label={`${t('ui.nom')} *`} value={name} onChangeText={setName} />
              <TextArea label="Géométrie GeoJSON (polygone fermé) *" value={geometry} onChangeText={setGeometry} minHeight={140} />
              <Text preset="caption" color={COLORS.slateGray}>{`Exemple : {"type":"Polygon","coordinates":[[[29.0,-1.0],[29.1,-1.0],[29.1,-1.1],[29.0,-1.0]]]}`}</Text>
              <View style={styles.group}>
                <Text preset="caption" color={COLORS.textPrimary}>Type de sol</Text>
                <ChipRow>
                  {['ARGILEUX', 'SABLEUX', 'LIMONEUX', 'SABLO_ARGILEUX', 'EQUILIBRE'].map((value) => (
                    <FilterChip key={value} label={value} active={soilType === value} onPress={() => setSoilType(soilType === value ? '' : value)} />
                  ))}
                </ChipRow>
              </View>
              <View style={styles.group}>
                <Text preset="caption" color={COLORS.textPrimary}>Culture actuelle</Text>
                {cultures.isError ? <ErrorState error={cultures.error} onRetry={() => void cultures.refetch()} /> : (
                  <ChipRow>
                    {(cultures.data ?? []).map((crop) => (
                      <FilterChip key={crop.id} label={crop.names?.fr ?? crop.slug} active={currentCropId === crop.id} onPress={() => setCurrentCropId(currentCropId === crop.id ? '' : crop.id)} />
                    ))}
                  </ChipRow>
                )}
              </View>
              <View style={styles.group}>
                <Text preset="caption" color={COLORS.textPrimary}>Statut</Text>
                <ChipRow>
                  {['ACTIVE', 'FALLOW', 'PREPARATION', 'ARCHIVED'].map((value) => (
                    <FilterChip key={value} label={value} active={status === value} onPress={() => setStatus(value)} />
                  ))}
                </ChipRow>
              </View>
              <TextArea label="Observations de terrain" value={description} onChangeText={setDescription} minHeight={100} optionalLabel="Optionnel" />
              <Input label="Code de parcelle (généré par l’API)" value={code || 'Généré après enregistrement'} editable={false} />
              <Input label="Superficie calculée (ha)" value={calculatedAreaHa === null ? 'Calculée après enregistrement' : String(calculatedAreaHa)} editable={false} />
              {error ? <ErrorState error={error} /> : null}
              {created ? <Button label="Retour aux parcelles" variant="outline" onPress={() => router.push(id ? `/farmer/plots/${id}` as never : '/farmer/plots')} /> : null}
              {!created ? <Button label={id ? 'Enregistrer les modifications' : t('ui.creer')} onPress={() => create.mutate()} loading={create.isPending} disabled={!name.trim() || !farmId.trim() || !geometry.trim()} /> : null}
            </View>
          </Card> : null}
        </AuthGate>
      </Section>
    </Screen>
  );
}
const styles = StyleSheet.create({ section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md }, form: { gap: SPACING.md }, group: { gap: SPACING.sm } });
