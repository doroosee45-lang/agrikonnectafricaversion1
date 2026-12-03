import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/services/realtime', () => ({ realtime: { disconnect: vi.fn(), connect: vi.fn() } }));
vi.mock('@/features/calls/realtime', () => ({ deconnecterTempsReel: vi.fn(), connecterTempsReel: vi.fn() }));
vi.mock('@/services/endpoints', () => ({
  authApi: {},
  adminApi: { dashboard: vi.fn(), dashboardExport: vi.fn() },
  referenceApi: { countries: vi.fn() },
  farmApi: { list: vi.fn() },
  verificationApi: { adminQueue: vi.fn() },
}));

import AdminDashboard from '@/pages/admin/Dashboard';
import { tr } from '@/i18n';
import { adminApi, farmApi, referenceApi, verificationApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';

/**
 * N1 — carte « file de vérification » du tableau de bord Web admin.
 * Contrat réel de `GET /admin/verifications` (`paginated()` du backend) :
 * le TABLEAU est `data` lui-même, la pagination est dans `meta`. L'ancienne
 * lecture `r.data?.items ?? []` donnait une carte toujours vide.
 */
const demande = (id: string) => ({
  id,
  subjectType: 'FARM',
  subjectId: `farm_${id}`,
  organizationId: `org_${id}`,
  level: 'PROFILE_VERIFIED',
  status: 'PENDING',
  reason: null,
  reviewedBy: null,
  reviewedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
});

const adminQueue = vi.mocked(verificationApi.adminQueue);

function rendre() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ status: 'authenticated', permissions: ['admin.users', 'verifications.review'] });
  vi.mocked(adminApi.dashboard).mockResolvedValue({ data: { pendingVerifications: 2 } } as never);
  vi.mocked(referenceApi.countries).mockResolvedValue({ data: [] } as never);
  vi.mocked(farmApi.list).mockResolvedValue({ data: [] } as never);
});
afterEach(() => cleanup());

describe('N1 — tableau de bord Web admin : carte de la file de vérification', () => {
  it('affiche les demandes lues dans `data` (tableau) ; échoue si la carte relit `data.items`', async () => {
    adminQueue.mockResolvedValue({
      data: [demande('abcde111'), demande('fghij222')],
      meta: { page: 1, limit: 4, total: 2, totalPages: 1 },
    } as never);
    rendre();

    // Code de piste = 4 premières lettres du type + 5 premiers caractères de l'id.
    expect(await screen.findByText('FARM-ABCDE')).toBeInTheDocument();
    expect(screen.getByText('FARM-FGHIJ')).toBeInTheDocument();
    expect(adminQueue).toHaveBeenCalledWith({ limit: 4 });
  });

  it('réponse sans tableau dans `data` : carte vide, sans erreur', async () => {
    adminQueue.mockResolvedValue({ data: { items: [demande('abcde111')] }, meta: { total: 1 } } as never);
    rendre();

    // La forme `{ items }` n'est pas le contrat : rien n'est inventé à partir d'elle.
    expect(await screen.findByText(tr('ui.aucuneDemandeDeVerificationEnAttente'))).toBeInTheDocument();
    expect(adminQueue).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('FARM-ABCDE')).toBeNull();
  });
});
