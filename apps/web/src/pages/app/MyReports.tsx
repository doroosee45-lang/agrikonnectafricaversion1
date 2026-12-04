import { useQuery } from '@tanstack/react-query';

import { AuthGate, Card, EmptyState, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { reportsApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';
import { formatRelative } from '@/lib/format';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme';
import { libelleStatutDeclarant, MOTIFS_SIGNALEMENT } from '@/features/messaging/moderation';

/**
 * P-02 (DN-4.8) — « Mes signalements » : le déclarant ne voit que ses propres
 * signalements, avec les quatre libellés DN-8 ; aucun détail interne de la
 * modération (décision, modérateur, justification) n'est affiché (DC-B6).
 */
export default function AppMyReports() {
  const { t, locale } = useI18n();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const fr = locale !== 'en';

  const mine = useQuery({
    queryKey: ['reports', 'mine'],
    queryFn: () => reportsApi.mine({ limit: 50 }).then((r) => r.data),
    enabled: isAuthenticated,
  });

  const libelleMotif = (code: string) => {
    const m = MOTIFS_SIGNALEMENT.find((x) => x.code === code);
    return m ? (fr ? m.fr : m.en) : code;
  };

  const items = mine.data ?? [];

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={t('ui.mesSignalements')} description={t('ui.mesSignalementsDescription')} icon="🚩">
        <Text preset="h1" style={{ marginBottom: 8 }}>{t('ui.mesSignalements')}</Text>
        <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 16 }}>{t('ui.mesSignalementsDescription')}</Text>
        {mine.isLoading ? <LoadingState count={3} height={50} /> : null}
        {mine.isError ? <ErrorState error={mine.error} onRetry={() => void mine.refetch()} showRequestId /> : null}
        {!mine.isLoading && !mine.isError && items.length === 0 ? (
          <EmptyState title={t('ui.mesSignalementsVide')} description="" icon="🚩" />
        ) : null}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((r) => (
            <Card key={r.id} tone="white" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <Text preset="bodyMd" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{libelleMotif(r.reason)}</Text>
                <Text preset="caption" color={COLORS.slateGray}>{formatRelative(r.createdAt, locale)}</Text>
              </div>
              <Text preset="bodySm" color={COLORS.forestGreen}>{libelleStatutDeclarant(r.status, fr)}</Text>
            </Card>
          ))}
        </div>
      </AuthGate>
    </Section>
  );
}
