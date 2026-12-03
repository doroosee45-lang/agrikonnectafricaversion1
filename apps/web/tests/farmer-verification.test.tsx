import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/services/realtime', () => ({ realtime: { disconnect: vi.fn(), connect: vi.fn() } }));
vi.mock('@/features/calls/realtime', () => ({ deconnecterTempsReel: vi.fn(), connecterTempsReel: vi.fn() }));
vi.mock('@/services/endpoints', () => ({
  authApi: {},
  verificationApi: { mine: vi.fn() },
}));

import FarmerVerification from '@/pages/farmer/Verification';
import { verificationApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme';

/**
 * N2b — écran producteur Web « Vérification » : ton de la puce du statut de
 * DEMANDE. Contrat backend : enum VerificationStatus = PENDING | APPROVED |
 * REJECTED ; `GET /verifications/me` renvoie `{ items, criteria }` (success()).
 * L'ancienne comparaison à `'VERIFIED'` colorait une demande approuvée comme
 * une demande en attente. Parité : Mobile farmer/verification.tsx compare déjà
 * à `APPROVED`.
 */
const demande = (id: string, status: string, level = 'PROFILE_VERIFIED') => ({
  id,
  subjectType: 'FARM',
  subjectId: `farm_${id}`,
  organizationId: 'org_1',
  level,
  status,
  reason: status === 'REJECTED' ? 'Pièce illisible' : null,
  reviewedBy: null,
  reviewedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
});

function rendre() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FarmerVerification />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ status: 'authenticated' });
});
afterEach(() => cleanup());

describe('N2b — écran producteur Web : statut de demande', () => {
  it('APPROVED → succès (vert), REJECTED → erreur, PENDING → avertissement ; échoue si `VERIFIED` revient', async () => {
    vi.mocked(verificationApi.mine).mockResolvedValue({
      data: { items: [demande('a', 'APPROVED'), demande('b', 'REJECTED'), demande('c', 'PENDING')], criteria: [] },
    } as never);
    rendre();

    expect(await screen.findByText('APPROVED')).toHaveStyle({ backgroundColor: COLORS.success });
    expect(screen.getByText('REJECTED')).toHaveStyle({ backgroundColor: COLORS.error });
    expect(screen.getByText('PENDING')).toHaveStyle({ backgroundColor: COLORS.warning });
  });

  it('le niveau (`ORGANIZATION_VERIFIED`) ne rend pas « vérifiée » une demande PENDING', async () => {
    vi.mocked(verificationApi.mine).mockResolvedValue({
      data: { items: [demande('d', 'PENDING', 'ORGANIZATION_VERIFIED')], criteria: [] },
    } as never);
    rendre();

    expect(await screen.findByText('PENDING')).toHaveStyle({ backgroundColor: COLORS.warning });
    expect(screen.getByText('PENDING')).not.toHaveStyle({ backgroundColor: COLORS.success });
  });
});
