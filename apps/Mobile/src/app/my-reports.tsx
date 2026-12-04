import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Card, EmptyState, ErrorState, LoadingState, Screen, Section, Text } from '@/components/ui';
import { libelleStatutDeclarant, MOTIFS_SIGNALEMENT } from '@/features/messaging/moderation';
import { formatRelative } from '@/lib/format';
import { reportsApi } from '@/services/api/endpoints';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

/**
 * P-02 (DN-4.8) — « Mes signalements » : le déclarant ne voit que ses propres
 * signalements, avec les quatre libellés DN-8 ; aucun détail interne de la
 * modération (DC-B6). Parité Web : pages/app/MyReports.tsx.
 */
export default function MesSignalements() {
  const { locale } = useI18n();
  const fr = locale !== 'en';
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const titre = fr ? 'Mes signalements' : 'My reports';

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
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={titre} subtitle={fr ? 'Suivi des signalements envoyés à la modération' : 'Follow the reports you sent to moderation'} back />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={titre} icon="flag-outline">
          {mine.isLoading ? <LoadingState count={3} height={64} /> : null}
          {mine.isError ? <ErrorState error={mine.error} onRetry={() => void mine.refetch()} /> : null}
          {!mine.isLoading && !mine.isError && items.length === 0 ? (
            <EmptyState title={fr ? 'Vous n’avez envoyé aucun signalement.' : 'You have not sent any report.'} icon="flag-outline" />
          ) : null}
          <View style={styles.liste}>
            {items.map((r) => (
              <Card key={r.id} tone="white" style={styles.ligne}>
                <View style={styles.corps}>
                  <Text preset="bodyMedium">{libelleMotif(r.reason)}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{formatRelative(r.createdAt, locale)}</Text>
                </View>
                <Text preset="bodySm" color={COLORS.forestGreen}>{libelleStatutDeclarant(r.status, fr)}</Text>
              </Card>
            ))}
          </View>
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  liste: { gap: SPACING.sm },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  corps: { flex: 1, gap: 2 },
});
