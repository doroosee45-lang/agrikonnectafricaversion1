import { useQuery } from '@tanstack/react-query';

import { RoleDashboard } from '@/components/app/RoleDashboard';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cooperativeApi, dashboardApi, organizationApi } from '@/services/api/endpoints';
import type { TenantDashboard } from '@/services/api/types';
import { useAuthStore } from '@/store/auth';

function value(data: TenantDashboard | undefined, key: string): number {
  return data?.tiles[key]?.value ?? 0;
}

export default function CooperativeMemberDashboard() {
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const organizations = useQuery({
    queryKey: ['organizations', 'member-dashboard'],
    queryFn: () => organizationApi.list().then((result) => result.data ?? []),
    enabled: isAuthenticated,
    retry: false,
  });
  const memberships = useQuery({
    queryKey: ['cooperatives', 'my-memberships'],
    queryFn: () => cooperativeApi.membershipsForCurrentUser().then((result) => result.data ?? []),
    enabled: isAuthenticated,
    retry: false,
  });
  const personalOrganization = organizations.data?.find((organization) => organization.type === 'INDIVIDUAL');
  const personalDashboard = useQuery({
    queryKey: ['dashboard', 'farmer', personalOrganization?.id],
    queryFn: () => dashboardApi.farmer(personalOrganization?.id).then((result) => result.data),
    enabled: isAuthenticated && Boolean(personalOrganization?.id),
    retry: false,
  });
  const activeMembership = memberships.data?.find((membership) => membership.status === 'ACTIVE');
  const membershipStatus = activeMembership?.status ?? memberships.data?.[0]?.status ?? 'Aucune adhésion';
  const farms = value(personalDashboard.data, 'farms');
  const plots = value(personalDashboard.data, 'plots');
  const harvests = value(personalDashboard.data, 'harvestRecords');
  const error = organizations.error ?? memberships.error ?? personalDashboard.error;

  return (
    <RoleDashboard
      title="Mon espace membre"
      subtitle={activeMembership?.cooperative.organization.name ?? 'Activité personnelle et adhésion coopérative'}
      metrics={[
        { label: 'Statut d’adhésion', value: membershipStatus },
        { label: 'Mes exploitations personnelles', value: formatNumber(farms, locale) },
        { label: 'Mes parcelles', value: formatNumber(plots, locale) },
        { label: 'Mes récoltes déclarées', value: formatNumber(harvests, locale) },
      ]}
      actions={[
        { label: 'Mes exploitations', route: '/farmer/farms' },
        { label: 'Mes parcelles', route: '/farmer/plots' },
        { label: 'Mes récoltes', route: '/farmer/productions' },
        { label: 'Informations collectives', route: '/organization/overview' },
      ]}
      loading={organizations.isLoading || memberships.isLoading || Boolean(personalOrganization && personalDashboard.isLoading)}
      error={error}
      onRetry={() => { void organizations.refetch(); void memberships.refetch(); if (personalOrganization) void personalDashboard.refetch(); }}
      hasData={Boolean(activeMembership) || farms > 0 || plots > 0 || harvests > 0}
      emptyMessage={personalOrganization
        ? 'Aucune activité personnelle ni adhésion active n’est encore enregistrée.'
        : 'Aucune organisation individuelle n’est rattachée à votre compte. Vos statistiques personnelles apparaîtront dès qu’elle sera créée.'}
    />
  );
}
