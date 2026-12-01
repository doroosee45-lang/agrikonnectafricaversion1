import { useQuery } from '@tanstack/react-query';

import { RoleDashboard } from '@/components/pages/RoleDashboard';
import { formatAreaHa, formatWeightKg } from '@/lib/format';
import { dashboardApi } from '@/services/endpoints';
import type { TenantDashboard } from '@/services/types';
import { useAuthStore } from '@/store/auth';

function value(data: TenantDashboard | undefined, key: string): number {
  return data?.tiles[key]?.value ?? 0;
}

export default function CompanyDashboard() {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const dashboard = useQuery({
    queryKey: ['dashboard', 'company'],
    queryFn: () => dashboardApi.farmer().then((result) => result.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const farms = value(dashboard.data, 'farms');
  const area = value(dashboard.data, 'totalAreaHa');
  const plots = value(dashboard.data, 'activePlots');
  const production = value(dashboard.data, 'productionKg');

  return (
    <RoleDashboard
      title="Tableau de bord entreprise"
      subtitle="Vue consolidée des exploitations et productions de l’organisation active"
      metrics={[
        { label: 'Multi-exploitations gérées', value: String(farms) },
        { label: 'Superficie cumulée', value: formatAreaHa(area, 'fr') },
        { label: 'Parcelles actives', value: String(plots) },
        { label: 'Productions consolidées', value: formatWeightKg(production, 'fr') },
      ]}
      actions={[
        { label: 'Exploitations', to: '/app/farms' },
        { label: 'Parcelles', to: '/app/plots' },
        { label: 'Productions et stocks V1', to: '/app/productions' },
        { label: 'Rapports', to: '/organization/overview' },
      ]}
      loading={dashboard.isLoading}
      error={dashboard.error}
      onRetry={() => void dashboard.refetch()}
      hasData={farms > 0 || plots > 0 || production > 0}
      emptyMessage="Aucune exploitation, parcelle ou production n’est encore enregistrée dans cette entreprise."
    />
  );
}
