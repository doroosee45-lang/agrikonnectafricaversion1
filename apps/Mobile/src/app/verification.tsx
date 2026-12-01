import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Card, Chip, EmptyState, ErrorState, LoadingState, Reveal, Screen, Section, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatDate } from '@/lib/format';
import { verificationApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

/**
 * ESPACE MEMBRE — mes vérifications (/verification), miroir de /app/verification
 * sur le Web : mêmes données (GET /verifications/me). C'est aussi l'écran
 * d'attente d'un compte non actif, comme sur le Web.
 */
export default function MesVerifications() {
  const { t, locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const query = useQuery({
    queryKey: queryKeys.verifications.mine,
    queryFn: () => verificationApi.mine().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const items = query.data ?? [];
  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={t('ui.mesVerifications')} subtitle={t('ui.demandesDeVerificationDeposeesParVotre')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.mesVerifications')} icon="shield-checkmark-outline">
          {query.isLoading ? (
            <LoadingState count={2} height={100} />
          ) : query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState title={t('ui.aucuneDemande')} description={t('ui.vousNAvezDeposeAucuneDemande')} icon="shield-checkmark-outline" />
          ) : (
            <View style={styles.list}>
              {items.map((verification, index) => (
                <Reveal key={verification.id} index={index} variant="up">
                  <Card tone="white" style={styles.card}>
                    <View style={styles.field}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.sujet')}</Text>
                      <Text preset="bodyMedium">{t('ui.niveau', { subjectType: verification.subjectType, level: verification.level })}</Text>
                    </View>
                    <View style={styles.field}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.statut')}</Text>
                      <Chip
                        label={verification.status}
                        tone={verification.status === 'APPROVED' ? 'success' : verification.status === 'REJECTED' ? 'error' : 'neutral'}
                        size="sm"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.demandeeLe')}</Text>
                      <Text preset="bodySm">{formatDate(verification.createdAt, locale)}</Text>
                    </View>
                    <View style={styles.field}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.instruiteLe')}</Text>
                      <Text preset="bodySm">{verification.reviewedAt ? formatDate(verification.reviewedAt, locale) : '—'}</Text>
                    </View>
                    {verification.reason ? (
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.motif_9f241', { reason: verification.reason })}</Text>
                    ) : null}
                  </Card>
                </Reveal>
              ))}
            </View>
          )}
          <Text preset="caption" color={COLORS.slateGray} style={styles.notice}>{t('ui.chaqueDecisionEstTraceeAvecSon_f0d7a')}</Text>
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  list: { gap: SPACING.sm },
  card: { gap: SPACING.sm },
  field: { gap: 4 },
  notice: { lineHeight: 18 },
});
