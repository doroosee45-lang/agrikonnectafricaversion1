import { StyleSheet, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, ErrorState, Reveal, Screen, Section, Text } from '@/components/ui';
import { adminApi } from '@/services/api/endpoints';
import { remettreFichierCsv } from '@/services/exportFichier';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

/** ADMIN — rapports et exports disponibles. */
export default function AdminReports() {
  const { t } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');

  // Audit WM-M3 — téléchargement authentifié puis partage (expo-file-system + expo-sharing).
  const exportFarms = useMutation({
    mutationFn: async () => {
      const csv = await adminApi.exportFarmsCsv();
      await remettreFichierCsv(`agrikonnect-exploitations-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    },
  });

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={t('ui.rapports')} subtitle={t('ui.exportsGeneresALaDemandeTraces')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.rapports')} icon="document-text-outline">
          <View style={styles.list}>
            <Reveal index={0} variant="up">
              <Card tone="white" style={styles.row}>
                <View style={styles.rowBody}>
                  <Text preset="bodyMedium">{t('ui.exportDesExploitations')}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.getAdminExportFarmsFichierGenere')}</Text>
                </View>
                <Button label={t('ui.telecharger')} onPress={() => exportFarms.mutate()} loading={exportFarms.isPending} variant="outline" size="sm" />
              </Card>
              {exportFarms.isError ? <ErrorState error={exportFarms.error} /> : null}
            </Reveal>

            <Card tone="pale">
              <Text preset="caption" color={COLORS.textPrimary}>{t('ui.lesExportsNeContiennentJamaisDe')}</Text>
            </Card>
          </View>
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  list: { gap: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  rowBody: { flex: 1, gap: 2 },
});
