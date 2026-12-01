import { useQuery } from '@tanstack/react-query';

import { RoleDashboard } from '@/components/pages/RoleDashboard';
import { formatWeightKg } from '@/lib/format';
import { cooperativeApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';

export default function CooperativeDashboard() {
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
  const pendingInvitations = summary.data?.pendingInvitations ?? 0;
  const productionKg = summary.data?.productionKg ?? 0;

  return (
    <RoleDashboard
      title="Tableau de bord coopérative"
      subtitle={coop.data?.organization?.name ?? 'Pilotage réel des adhésions et productions consenties'}
      metrics={[
        { label: 'Membres actifs', value: String(members) },
        { label: 'Invitations en attente', value: String(pendingInvitations) },
        { label: 'Exploitations rattachées', value: String(farms), detail: summary.data?.overview.farms.scope },
        { label: 'Production collective consolidée', value: formatWeightKg(productionKg, 'fr'), detail: 'Somme des productions partagées avec consentement' },
      ]}
      actions={[
        { label: 'Gérer les membres', to: '/organization/members' },
        { label: 'Inviter un producteur', to: '/organization/invitations' },
        { label: 'Productions collectives', to: '/organization/overview' },
      ]}
      loading={coop.isLoading || Boolean(coopId && summary.isLoading)}
      error={error}
      onRetry={() => { void coop.refetch(); if (coopId) void summary.refetch(); }}
      hasData={members > 0 || farms > 0 || productionKg > 0}
      emptyMessage="Aucun membre, exploitation ou production consentie n'est encore rattaché à cette coopérative."
    />
  );
}
