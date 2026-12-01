import { useQuery } from '@tanstack/react-query';

import { RoleDashboard } from '@/components/app/RoleDashboard';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { dashboardApi } from '@/services/api/endpoints';
import type { TenantDashboard } from '@/services/api/types';
import { useAuthStore } from '@/store/auth';

function value(data: TenantDashboard | undefined, key: string): number {
  return data?.tiles[key]?.value ?? 0;
}

export default function AgronomistDashboard() {
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const dashboard = useQuery({
    queryKey: ['dashboard', 'agronomist'],
    queryFn: () => dashboardApi.farmer().then((result) => result.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const farms = value(dashboard.data, 'farms');
  const analyzed = value(dashboard.data, 'analyzedPlots');
  const assessments = value(dashboard.data, 'soilAssessments');

  return (
    <RoleDashboard
      title="Tableau de bord agronome"
      subtitle="Suivi technique fondé sur les exploitations et observations accessibles"
      metrics={[
        { label: 'Exploitations suivies', value: formatNumber(farms, locale) },
        { label: 'Parcelles analysées', value: formatNumber(analyzed, locale) },
        { label: 'Observations pédologiques enregistrées', value: formatNumber(assessments, locale) },
        { label: 'Diagnostics techniques', value: 'Non disponible en V1', detail: 'Aucun module de diagnostic V1 ne fournit ce compteur.' },
      ]}
      actions={[
        { label: 'Exploitations autorisées', route: '/farmer/farms' },
        { label: 'Parcelles suivies', route: '/farmer/plots' },
        { label: 'Observations et sols', route: '/farmer/soil' },
      ]}
      loading={dashboard.isLoading}
      error={dashboard.error}
      onRetry={() => void dashboard.refetch()}
      hasData={farms > 0 || analyzed > 0 || assessments > 0}
      emptyMessage="Aucune exploitation autorisée ou observation pédologique n’est encore disponible."
    />
  );
}
