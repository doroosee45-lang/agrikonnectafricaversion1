import { Link } from 'react-router-dom';

import { AuthGate, Button, Card, EmptyState, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

export interface RoleDashboardMetric {
  label: string;
  value: string;
  detail?: string;
}

export interface RoleDashboardAction {
  label: string;
  to: string;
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
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={title} icon="🌱">
        <div style={{ maxWidth: 1120, margin: '0 auto', display: 'grid', gap: 20 }}>
          <header>
            <Text preset="h1">{title}</Text>
            <Text preset="bodyMd" color="#64748B">{subtitle}</Text>
          </header>
          {loading ? (
            <LoadingState count={3} height={110} />
          ) : error ? (
            <ErrorState error={error} onRetry={onRetry} showRequestId />
          ) : (
            <>
              {!hasData ? <EmptyState title="Aucune donnée V1" description={emptyMessage} icon="leaf" /> : null}
              <div style={metricGrid}>
                {metrics.map((metric) => (
                  <Card key={metric.label} tone="white">
                    <Text preset="caption" color="#64748B">{metric.label}</Text>
                    <Text preset="numeric" color="#1B4332">{metric.value}</Text>
                    {metric.detail ? <Text preset="caption" color="#64748B">{metric.detail}</Text> : null}
                  </Card>
                ))}
              </div>
              <Card tone="white">
                <Text preset="h3" style={{ marginBottom: 12 }}>Actions rapides</Text>
                <div style={actionRow}>
                  {actions.map((action) => (
                    <Link key={action.to} to={action.to} style={{ textDecoration: 'none' }}>
                      <Button label={action.label} variant="outline" />
                    </Link>
                  ))}
                </div>
              </Card>
            </>
          )}
        </div>
      </AuthGate>
    </Section>
  );
}

const metricGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
  gap: 12,
} as const;
const actionRow = { display: 'flex', flexWrap: 'wrap', gap: 10 } as const;
