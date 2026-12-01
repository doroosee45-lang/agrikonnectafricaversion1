import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';

import { FarmerHeader } from '@/components/farmer/FarmerHeader';
import { AuthGate, Button, Card, ErrorState, FilterChip, Input, LoadingState, Screen, Section, Text, TextArea } from '@/components/ui';
import { ENREGISTRE_HORS_LIGNE, ecrireOuMettreEnFile } from '@/services/ecrituresHorsLigne';
import { farmApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

export default function FarmerFarmCreate() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id;
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const farm = useQuery({
    queryKey: queryKeys.farms.one(id ?? ''),
    queryFn: () => farmApi.get(id ?? '').then((result) => result.data),
    enabled: isAuthenticated && Boolean(id),
    retry: false,
  });
  const [name, setName] = useState('');
  const [farmType, setFarmType] = useState('FAMILIALE');
  const [countryCode, setCountryCode] = useState('CD');
  const [province, setProvince] = useState('');
  const [territory, setTerritory] = useState('');
  const [sector, setSector] = useState('');
  const [village, setVillage] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [totalAreaHa, setTotalAreaHa] = useState('');
  const [managerName, setManagerName] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState('');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!farm.data) return;
    setName(farm.data.name);
    setFarmType(farm.data.farmType);
    setCountryCode(farm.data.countryCode);
    setProvince(farm.data.province ?? '');
    setTerritory(farm.data.territory ?? '');
    setSector(farm.data.sector ?? '');
    setVillage(farm.data.village ?? '');
    setLatitude(farm.data.latitude === null ? '' : String(farm.data.latitude));
    setLongitude(farm.data.longitude === null ? '' : String(farm.data.longitude));
    setTotalAreaHa(farm.data.totalAreaHa === null ? '' : String(farm.data.totalAreaHa));
    setManagerName(farm.data.managerName ?? '');
    setDescription(farm.data.description ?? '');
    setPhotos((farm.data.photos ?? []).join(', '));
  }, [farm.data]);

  const create = useMutation({
    mutationFn: () =>
      ecrireOuMettreEnFile({
        methode: id ? 'PATCH' : 'POST',
        url: id ? `/farms/${id}` : '/farms',
        corps: {
          name: name.trim(),
          farmType,
          countryCode,
          province: province.trim(),
          territory: territory.trim(),
          sector: sector.trim() || undefined,
          village: village.trim() || undefined,
          latitude: latitude ? Number(latitude) : undefined,
          longitude: longitude ? Number(longitude) : undefined,
          totalAreaHa: totalAreaHa ? Number(totalAreaHa) : undefined,
          managerName: managerName.trim() || undefined,
          description: description.trim() || undefined,
          photos: photos.split(',').map((url) => url.trim()).filter(Boolean),
        },
        libelle: `${id ? 'Modification de l’exploitation' : t('ui.nouvelleExploitation')} « ${name.trim()} »`,
        invalider: [queryKeys.farms.all as unknown as string[], queryKeys.me as unknown as string[]],
        ...(id ? { garde: { url: `/farms/${id}`, base: farm.data } } : {}),
      }),
    onSuccess: (resultat) => {
      setError(null);
      if (resultat.enFile) Alert.alert(id ? 'Modification de l’exploitation' : t('ui.nouvelleExploitation'), ENREGISTRE_HORS_LIGNE);
      if (id) router.push(`/farmer/farms/${id}` as never);
      else router.push('/farmer/farms');
    },
    onError: (caught) => setError(caught),
  });

  const capturePosition = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Autorisation de localisation refusée.');
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLatitude(String(position.coords.latitude));
      setLongitude(String(position.coords.longitude));
      setError(null);
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Screen background={COLORS.naturalWhite}>
      <FarmerHeader title={id ? 'Modifier l’exploitation' : t('ui.nouvelleExploitation')} subtitle={t('ui.lesInformationsSaisiesSontMarqueesDeclarees')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.nouvelleExploitation')} icon="add-circle-outline">
          {id && farm.isLoading ? <LoadingState count={2} height={100} /> : null}
          {id && farm.isError ? <ErrorState error={farm.error} onRetry={() => void farm.refetch()} /> : null}
          {(!id || farm.data) && !farm.isError ? <Card tone="white">
            <View style={styles.form}>
              <Input label={`${t('ui.nom')} *`} value={name} onChangeText={setName} />
              <View style={styles.group}>
                <Text preset="caption" color={COLORS.textPrimary}>Type d’exploitation *</Text>
                <View style={styles.row}>
                  {[
                    ['FAMILIALE', 'Familiale'],
                    ['SEMI_INDUSTRIELLE', 'Semi-industrielle'],
                    ['AGRO_INDUSTRIELLE', 'Agro-industrielle'],
                    ['EXPERIMENTALE', 'Expérimentale'],
                  ].map(([value, label]) => (
                    <FilterChip key={value} label={label} active={farmType === value} onPress={() => setFarmType(value)} />
                  ))}
                </View>
              </View>
              <View style={styles.row2}>
                <Input label={`${t('ui.codePays')} *`} value={countryCode} onChangeText={(v) => setCountryCode(v.toUpperCase().slice(0, 2))} maxLength={2} />
                <Input label={`${t('ui.province')} *`} value={province} onChangeText={setProvince} />
              </View>
              <Input label="Territoire ou commune *" value={territory} onChangeText={setTerritory} />
              <View style={styles.row2}>
                <Input label="Secteur / Chefferie" value={sector} onChangeText={setSector} optionalLabel="Optionnel" />
                <Input label="Village / Localité" value={village} onChangeText={setVillage} optionalLabel="Optionnel" />
              </View>
              <Button label="Ma position GPS" variant="outline" onPress={() => void capturePosition()} />
              <View style={styles.row2}>
                <Input label="Latitude WGS84" value={latitude} onChangeText={setLatitude} keyboardType="decimal-pad" optionalLabel="Optionnel" />
                <Input label="Longitude WGS84" value={longitude} onChangeText={setLongitude} keyboardType="decimal-pad" optionalLabel="Optionnel" />
              </View>
              <Input label="Superficie indicative (ha)" value={totalAreaHa} onChangeText={setTotalAreaHa} keyboardType="decimal-pad" optionalLabel="Optionnel" />
              <Input label="Nom du responsable d’exploitation" value={managerName} onChangeText={setManagerName} optionalLabel="Optionnel" />
              <TextArea label={t('ui.description')} value={description} onChangeText={setDescription} minHeight={100} optionalLabel="Optionnel" />
              <Input label="Photos de terrain (URLs séparées par des virgules)" value={photos} onChangeText={setPhotos} autoCapitalize="none" optionalLabel="Optionnel" />
              {error ? <ErrorState error={error} /> : null}
              <Button label={id ? 'Enregistrer les modifications' : t('ui.creer')} onPress={() => create.mutate()} loading={create.isPending} disabled={!name.trim() || !province.trim() || !territory.trim()} />
            </View>
          </Card> : null}
        </AuthGate>
      </Section>
    </Screen>
  );
}
const styles = StyleSheet.create({ section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md }, form: { gap: SPACING.md }, row2: { flexDirection: 'row', gap: SPACING.sm }, group: { gap: SPACING.sm }, row: { flexDirection: 'row', gap: SPACING.xs, flexWrap: 'wrap' } });
