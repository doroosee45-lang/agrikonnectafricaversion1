import { motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { adminApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS, DURATION, EASE } from '@/theme';
import { useI18n } from '@/i18n';

/** ADMIN — rapports et exports disponibles. */
export default function AdminReports() {
  const { t } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');

  /**
   * Audit WM-M3 — téléchargement authentifié (en-tête Authorization), puis
   * enregistrement local via une URL `blob:` révoquée aussitôt.
   */
  const exportFarms = useMutation({
    mutationFn: () => adminApi.exportFarmsCsv(),
    onSuccess: (csv) => {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const lien = document.createElement('a');
      lien.href = url;
      lien.download = `agrikonnect-exploitations-${new Date().toISOString().slice(0, 10)}.csv`;
      lien.click();
      URL.revokeObjectURL(url);
    },
  });

  const dashboard = useQuery({
        queryKey: queryKeys.admin.dashboard({}),
    queryFn: () => adminApi.dashboard().then((result) => result.data),
    enabled: isAuthenticated,
  });

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={t('ui.rapports')} description={t('ui.exportsEtRapportsDisponibles')} icon="📑">
        <Text preset="h1" style={{ marginBottom: 8 }}>{t('ui.rapports')}</Text>
        <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 32 }}>{t('ui.exportsGeneresALaDemandeChaque')}</Text>

        {dashboard.isLoading ? (
          <LoadingState count={1} height={100} />
        ) : dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} showRequestId />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.base / 1000, ease: EASE.out }}>
              <Card tone="white" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <div>
                  <Text preset="bodyMd" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{t('ui.exportDesExploitations')}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{t('ui.getAdminExportFarmsFichierGenere')}</Text>
                </div>
                <Button label={t('ui.telecharger')} onClick={() => exportFarms.mutate()} loading={exportFarms.isPending} variant="outline" size="sm" />
              </Card>
              {exportFarms.isError ? <ErrorState error={exportFarms.error} showRequestId /> : null}
            </motion.div>

            <Card tone="pale" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ fontSize: 18 }}>🔒</span>
              <Text preset="caption" color={COLORS.textPrimary} style={{ lineHeight: 1.7 }}>{t('ui.lesExportsNeContiennentJamaisDe')}</Text>
            </Card>
          </div>
        )}
      </AuthGate>
    </Section>
  );
}
