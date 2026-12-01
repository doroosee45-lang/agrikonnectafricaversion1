import { useQuery } from '@tanstack/react-query';

import { RoleDashboard } from '@/components/pages/RoleDashboard';
import { dashboardApi } from '@/services/endpoints';
import type { TenantDashboard } from '@/services/types';
import { useAuthStore } from '@/store/auth';

function value(data: TenantDashboard | undefined, key: string): number {
  return data?.tiles[key]?.value ?? 0;
}

export default function AgronomistDashboard() {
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
        { label: 'Exploitations suivies', value: String(farms) },
        { label: 'Parcelles analysées', value: String(analyzed) },
        { label: 'Observations pédologiques enregistrées', value: String(assessments) },
        { label: 'Diagnostics techniques', value: 'Non disponible en V1', detail: 'Aucun module de diagnostic V1 ne fournit ce compteur.' },
      ]}
      actions={[
        { label: 'Exploitations autorisées', to: '/app/farms' },
        { label: 'Parcelles suivies', to: '/app/plots' },
        { label: 'Observations et sols', to: '/app/soil' },
      ]}
      loading={dashboard.isLoading}
      error={dashboard.error}
      onRetry={() => void dashboard.refetch()}
      hasData={farms > 0 || analyzed > 0 || assessments > 0}
      emptyMessage="Aucune exploitation autorisée ou observation pédologique n’est encore disponible."
    />
  );
}
