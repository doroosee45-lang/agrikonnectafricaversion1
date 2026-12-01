import { router } from 'expo-router';
import { View } from 'react-native';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, EmptyState, ErrorState, LoadingState, Screen, Section, Text } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

export interface RoleDashboardMetric {
  label: string;
  value: string;
  detail?: string;
}

export interface RoleDashboardAction {
  label: string;
  route: string;
}

export function RoleDashboard({
  title,
  subtitle,
  metrics,
  actions,
  loading,
  error,
  onRetry,
  hasData,
  emptyMessage,
}: {
  title: string;
  subtitle: string;
  metrics: RoleDashboardMetric[];
  actions: RoleDashboardAction[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  hasData: boolean;
  emptyMessage: string;
}) {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={title} subtitle={subtitle} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={title} icon="stats-chart-outline">
          {loading ? (
            <LoadingState count={3} height={100} />
          ) : error ? (
            <ErrorState error={error} onRetry={onRetry} />
          ) : (
            <>
              {!hasData ? <EmptyState title="Aucune donnée V1" description={emptyMessage} icon="leaf-outline" /> : null}
              <View>
                {metrics.map((metric) => (
                  <Card key={metric.label} tone="white" style={styles.metric}>
                    <Text preset="caption" color={COLORS.slateGray}>{metric.label}</Text>
                    <Text preset="numeric" color={COLORS.livingGreen}>{metric.value}</Text>
                    {metric.detail ? <Text preset="caption" color={COLORS.slateGray}>{metric.detail}</Text> : null}
                  </Card>
                ))}
              </View>
              <Card tone="white" style={styles.actions}>
                <Text preset="h3" color={COLORS.textPrimary}>Actions rapides</Text>
                {actions.map((action) => (
                  <Button
                    key={action.route}
                    label={action.label}
                    variant="outline"
                    onPress={() => router.push(action.route as never)}
                  />
                ))}
              </Card>
            </>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = {
  section: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  metric: { gap: SPACING.xs, marginBottom: SPACING.sm },
  actions: { gap: SPACING.sm },
};
