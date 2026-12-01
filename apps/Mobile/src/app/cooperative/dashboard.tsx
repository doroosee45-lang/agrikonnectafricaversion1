import { useQuery } from '@tanstack/react-query';

import { RoleDashboard } from '@/components/app/RoleDashboard';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cooperativeApi } from '@/services/api/endpoints';
import { useAuthStore } from '@/store/auth';

export default function CooperativeDashboard() {
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const coop = useQuery({
    queryKey: ['cooperatives', 'current'],
    queryFn: () => cooperativeApi.current().then((result) => result.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const coopId = coop.data?.id ?? '';
  const summary = useQuery({
    queryKey: ['cooperatives', coopId, 'role-dashboard'],
    queryFn: async () => {
      const [overview, invitations] = await Promise.all([
        cooperativeApi.overview(coopId).then((result) => result.data),
        cooperativeApi.members(coopId, { status: 'INVITED', limit: 1 }),
      ]);
      const productionKg = overview.productions.byCrop.reduce((total, row) => total + Number(row.quantityKg), 0);
      return {
        overview,
        pendingInvitations: invitations.meta?.total ?? invitations.data.length,
        productionKg,
      };
    },
    enabled: isAuthenticated && Boolean(coopId),
    retry: false,
  });
  const error = coop.error ?? summary.error;
  const members = summary.data?.overview.members.total ?? 0;
  const farms = summary.data?.overview.farms.count ?? 0;
  const invitations = summary.data?.pendingInvitations ?? 0;
  const productionKg = summary.data?.productionKg ?? 0;

  return (
    <RoleDashboard
      title="Vue globale coopérative"
      subtitle={coop.data?.organization?.name ?? 'Membres, adhésions et productions consenties'}
      metrics={[
        { label: 'Membres actifs', value: formatNumber(members, locale) },
        { label: 'Invitations en attente', value: formatNumber(invitations, locale) },
        { label: 'Exploitations rattachées', value: formatNumber(farms, locale), detail: summary.data?.overview.farms.scope },
        { label: 'Production collective consolidée', value: `${formatNumber(productionKg, locale)} kg`, detail: 'Somme des productions partagées avec consentement' },
      ]}
      actions={[
        { label: 'Gérer les membres', route: '/organization/members' },
        { label: 'Inviter un producteur', route: '/organization/invitations' },
        { label: 'Productions collectives', route: '/organization/overview' },
      ]}
      loading={coop.isLoading || Boolean(coopId && summary.isLoading)}
      error={error}
      onRetry={() => { void coop.refetch(); if (coopId) void summary.refetch(); }}
      hasData={members > 0 || farms > 0 || productionKg > 0}
      emptyMessage="Aucun membre, exploitation ou production consentie n'est encore rattaché à cette coopérative."
    />
  );
}
