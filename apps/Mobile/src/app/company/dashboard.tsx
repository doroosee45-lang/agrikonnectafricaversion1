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

export default function CompanyDashboard() {
  const { locale } = useI18n();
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
        { label: 'Multi-exploitations gérées', value: formatNumber(farms, locale) },
        { label: 'Superficie cumulée', value: `${formatNumber(area, locale, 1)} ha` },
        { label: 'Parcelles actives', value: formatNumber(plots, locale) },
        { label: 'Productions consolidées', value: `${formatNumber(production, locale)} kg` },
      ]}
      actions={[
        { label: 'Exploitations', route: '/farmer/farms' },
        { label: 'Parcelles', route: '/farmer/plots' },
        { label: 'Productions et stocks V1', route: '/farmer/productions' },
        { label: 'Rapports', route: '/organization/overview' },
      ]}
      loading={dashboard.isLoading}
      error={dashboard.error}
      onRetry={() => void dashboard.refetch()}
      hasData={farms > 0 || plots > 0 || production > 0}
      emptyMessage="Aucune exploitation, parcelle ou production n’est encore enregistrée dans cette entreprise."
    />
  );
}
