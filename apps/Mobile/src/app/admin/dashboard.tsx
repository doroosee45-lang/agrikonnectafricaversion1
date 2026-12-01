import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, ErrorState, LoadingState, Screen, Section, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { adminApi, verificationApi } from '@/services/api/endpoints';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

type ExecutiveDashboard = {
  users?: number;
  usersActive?: number;
  usersMfa?: number;
  organizationsIndividual?: number;
  organizationsCooperative?: number;
  organizationsCompany?: number;
  farms?: number;
  plots?: number;
  productions?: number;
  pendingVerifications?: number;
  openReports?: number;
};

type VerificationItem = { id: string; subjectType?: string; level?: string; status?: string };
type AuditItem = { id?: string; action?: string; resource?: string; resourceId?: string; createdAt?: string };

const listItems = (data: unknown): VerificationItem[] => {
  if (Array.isArray(data)) return data as VerificationItem[];
  if (data && typeof data === 'object' && 'items' in data && Array.isArray(data.items)) {
    return data.items as VerificationItem[];
  }
  return [];
};

export default function AdminDashboard() {
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const dashboard = useQuery({
    queryKey: ['admin', 'executive-dashboard'],
    queryFn: () => adminApi.dashboard().then((result) => result.data as ExecutiveDashboard),
    enabled: isAuthenticated,
    retry: false,
  });
  const verifications = useQuery({
    queryKey: ['admin', 'executive-dashboard', 'verifications'],
    queryFn: () => verificationApi.adminQueue({ limit: 5 }).then((result) => listItems(result.data)),
    enabled: isAuthenticated,
    retry: false,
  });
  const audit = useQuery({
    queryKey: ['admin', 'executive-dashboard', 'audit'],
    queryFn: () => adminApi.audit({ limit: 5 }).then((result) => result.data as AuditItem[]),
    enabled: isAuthenticated,
    retry: false,
  });

  const data = dashboard.data;
  const count = (value: number | undefined) => formatNumber(value ?? 0, locale);
  const organizations =
    (data?.organizationsIndividual ?? 0) +
    (data?.organizationsCooperative ?? 0) +
    (data?.organizationsCompany ?? 0);

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader
        title="Cockpit exécutif"
        subtitle="Pilotage V1 et décisions rapides"
        ctaLabel="Comptes"
        onCtaPress={() => router.push('/admin/users')}
      />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title="Cockpit exécutif" icon="stats-chart-outline">
          <Card tone="pale" style={styles.webNotice}>
            <Text preset="bodyMedium" color={COLORS.livingGreen}>
              La gestion complète des matrices de permissions, des paramètres globaux, des feature flags et des exports d'audit volumineux est optimisée sur le portail Web AgriKonnect Africa.
            </Text>
            <Text preset="caption" color={COLORS.slateGray}>
              Les routes détaillées restent accessibles depuis le menu ou un lien direct.
            </Text>
          </Card>

          {dashboard.isLoading ? (
            <LoadingState count={3} height={90} />
          ) : dashboard.isError ? (
            <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
          ) : (
            <>
              <Text preset="h3" color={COLORS.textPrimary}>Indicateurs plateforme</Text>
              <View style={styles.grid}>
                {[
                  { label: 'Utilisateurs actifs', value: count(data?.usersActive) },
                  { label: 'Organisations', value: count(organizations) },
                  { label: 'Exploitations', value: count(data?.farms) },
                  { label: 'Parcelles', value: count(data?.plots) },
                  { label: 'Récoltes déclarées', value: count(data?.productions) },
                  { label: 'Comptes MFA actifs', value: count(data?.usersMfa) },
                ].map((metric) => (
                  <Card key={metric.label} tone="white" style={styles.metric}>
                    <Text preset="caption" color={COLORS.slateGray}>{metric.label}</Text>
                    <Text preset="numeric" color={COLORS.livingGreen}>{metric.value}</Text>
                  </Card>
                ))}
              </View>

              <Card tone="white" style={styles.actions}>
                <Text preset="h3" color={COLORS.textPrimary}>Actions rapides</Text>
                <Button label={`Comptes à vérifier (${count(data?.pendingVerifications)})`} icon="shield-checkmark-outline" onPress={() => router.push('/admin/verifications')} />
                <Button label="Organisations en attente" icon="business-outline" variant="outline" onPress={() => router.push('/admin/cooperatives')} />
                <Button label={`Alertes ouvertes (${count(data?.openReports)})`} icon="warning-outline" variant="outline" onPress={() => router.push('/admin/reports')} />
                <Button label="Journal d’audit" icon="document-text-outline" variant="outline" onPress={() => router.push('/admin/audit')} />
                <View style={styles.accountActions}>
                  <Button label="Mon profil" icon="person-outline" variant="ghost" size="sm" onPress={() => router.push('/profil')} />
                  <Button label="Gérer MFA" icon="lock-closed-outline" variant="ghost" size="sm" onPress={() => router.push('/auth/mfa')} />
                  <Button label="Notifications" icon="notifications-outline" variant="ghost" size="sm" onPress={() => router.push('/notifications')} />
                </View>
              </Card>
            </>
          )}

          <Card tone="white" style={styles.listCard}>
            <View style={styles.listHeader}>
              <Text preset="h3" color={COLORS.textPrimary}>Vérifications à traiter</Text>
              <Button label="Ouvrir" variant="ghost" size="sm" onPress={() => router.push('/admin/verifications')} />
            </View>
            {verifications.isLoading ? (
              <LoadingState count={2} height={54} />
            ) : verifications.isError ? (
              <ErrorState error={verifications.error} onRetry={() => void verifications.refetch()} />
            ) : (verifications.data ?? []).length === 0 ? (
              <Text preset="caption" color={COLORS.slateGray}>Aucune vérification en attente.</Text>
            ) : (
              (verifications.data ?? []).map((item) => (
                <View key={item.id} style={styles.listItem}>
                  <Text preset="bodySm" color={COLORS.textPrimary}>{item.subjectType ?? 'Compte'} · {item.level ?? 'À examiner'}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{item.status ?? 'PENDING'}</Text>
                </View>
              ))
            )}
          </Card>

          <Card tone="white" style={styles.listCard}>
            <View style={styles.listHeader}>
              <Text preset="h3" color={COLORS.textPrimary}>Derniers événements d’audit</Text>
              <Button label="Tout voir" variant="ghost" size="sm" onPress={() => router.push('/admin/audit')} />
            </View>
            {audit.isLoading ? (
              <LoadingState count={2} height={54} />
            ) : audit.isError ? (
              <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
            ) : (audit.data ?? []).length === 0 ? (
              <Text preset="caption" color={COLORS.slateGray}>Aucun événement d’audit à afficher.</Text>
            ) : (
              (audit.data ?? []).map((item, index) => (
                <View key={item.id ?? `${item.action ?? 'event'}-${index}`} style={styles.listItem}>
                  <Text preset="bodySm" color={COLORS.textPrimary}>{item.action ?? 'Événement'}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>
                    {[item.resource, item.resourceId, item.createdAt ? new Date(item.createdAt).toLocaleString(locale) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              ))
            )}
          </Card>
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  webNotice: { gap: SPACING.xs, borderLeftWidth: 4, borderLeftColor: '#BC4749' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  metric: { flexGrow: 1, flexBasis: '46%', gap: SPACING.xs },
  actions: { gap: SPACING.sm },
  accountActions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  listCard: { gap: SPACING.sm },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  listItem: { paddingVertical: SPACING.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.lightBorder, gap: 2 },
});
