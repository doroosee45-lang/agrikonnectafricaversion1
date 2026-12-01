import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';

import { FarmerHeader } from '@/components/farmer/FarmerHeader';
import { useEnAttente } from '@/components/app/EnAttenteDEnvoi';
import { AuthGate, Button, Card, ChipRow, ErrorState, FilterChip, Input, Screen, Section, Text } from '@/components/ui';
import { farmApi } from '@/services/api/endpoints';
import { ENREGISTRE_HORS_LIGNE, ecrireOuMettreEnFile } from '@/services/ecrituresHorsLigne';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

export default function FarmerPlotCreate() {
  const { t } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const [farmId, setFarmId] = useState('');
  const [name, setName] = useState('');
  const [areaHa, setAreaHa] = useState('');
  const [error, setError] = useState<unknown>(null);

  // Exploitations saisies hors ligne : sans identifiant serveur tant qu'elles ne sont pas envoyées.
  const fermesEnAttente = useEnAttente('/farms').filter((e) => !e.refusDefinitif);
  // Exploitations depuis le cache (disponibles hors ligne) : plus d'identifiant à taper.
  const exploitations = useQuery({
    queryKey: queryKeys.farms.list({ limit: 100 }),
    queryFn: () => farmApi.list({ limit: 100 }).then((r) => r.data),
  });
  // Hors ligne : la parcelle est gardée sur le téléphone et envoyée au retour du réseau.
  const create = useMutation({
    mutationFn: () =>
      ecrireOuMettreEnFile({
        methode: 'POST',
        url: '/plots',
        corps: { farmId: farmId.trim(), name: name.trim(), areaHa: areaHa ? Number(areaHa) : undefined },
        libelle: `${t('ui.nouvelleParcelle')} « ${name.trim()} »`,
        invalider: [queryKeys.plots.all as unknown as string[], queryKeys.me as unknown as string[]],
      }),
    onSuccess: (resultat) => {
      setError(null);
      if (resultat.enFile) Alert.alert(t('ui.nouvelleParcelle'), ENREGISTRE_HORS_LIGNE);
      router.push('/farmer/plots');
    },
    onError: (caught) => setError(caught),
  });

  return (
    <Screen background={COLORS.naturalWhite}>
      <FarmerHeader title={t('ui.nouvelleParcelle')} subtitle={t('ui.laLocalisationSaisieEstApproximative')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.nouvelleParcelle')} icon="add-circle-outline">
          <Card tone="white">
            <View style={styles.form}>
              {(exploitations.data ?? []).length > 0 ? (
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
              <Input label={t('ui.nom')} value={name} onChangeText={setName} />
              <Input label={t('ui.surfaceHa')} value={areaHa} onChangeText={setAreaHa} keyboardType="numeric" />
              {error ? <ErrorState error={error} /> : null}
              <Button label={t('ui.creer')} onPress={() => create.mutate()} loading={create.isPending} disabled={!name.trim() || !farmId.trim()} />
            </View>
          </Card>
        </AuthGate>
      </Section>
    </Screen>
  );
}
const styles = StyleSheet.create({ section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md }, form: { gap: SPACING.md } });
