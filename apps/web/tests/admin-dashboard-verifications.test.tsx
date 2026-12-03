import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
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
import { ROUGE, TERRE, VERT } from '@/theme/agrikonnect';

/**
 * N1 — carte « file de vérification » du tableau de bord Web admin.
 * Contrat réel de `GET /admin/verifications` (`paginated()` du backend) :
 * le TABLEAU est `data` lui-même, la pagination est dans `meta`. L'ancienne
 * lecture `r.data?.items ?? []` donnait une carte toujours vide.
 */
const demande = (id: string, status = 'PENDING', level = 'PROFILE_VERIFIED') => ({
  id,
  subjectType: 'FARM',
  subjectId: `farm_${id}`,
  organizationId: `org_${id}`,
  level,
  status,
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

/** Piste de la carte (code → conteneur `rounded-2xl`), pour lire SES libellés et SON ton. */
const piste = async (code: string) => {
  const conteneur = (await screen.findByText(code)).closest('div.rounded-2xl');
  if (!(conteneur instanceof HTMLElement)) throw new Error(`piste ${code} introuvable`);
  return conteneur;
};

describe('N2 — statut de DEMANDE dans la carte (PENDING | APPROVED | REJECTED)', () => {
  it('libellé, ton et code de droite pour les trois statuts du contrat ; échoue si `VERIFIED` revient', async () => {
    adminQueue.mockResolvedValue({
      data: [demande('aaaaa111', 'PENDING'), demande('bbbbb222', 'APPROVED'), demande('ccccc333', 'REJECTED')],
      meta: { page: 1, limit: 4, total: 3, totalPages: 1 },
    } as never);
    rendre();

    const attente = await piste('FARM-AAAAA');
    const approuvee = await piste('FARM-BBBBB');
    const rejetee = await piste('FARM-CCCCC');

    expect(within(attente).getByText(tr('ui.enAttente'))).toHaveStyle({ backgroundColor: TERRE[100] });
    expect(within(attente).getByText(tr('ui.trackCodeReview'))).toBeInTheDocument();

    expect(within(approuvee).getByText(tr('common.verified'))).toHaveStyle({ backgroundColor: VERT[100] });
    expect(within(approuvee).getByText('OK')).toBeInTheDocument();
    expect(within(approuvee).queryByText(tr('ui.enAttente'))).toBeNull();

    expect(within(rejetee).getByText(tr('ui.rejete'))).toHaveStyle({ backgroundColor: ROUGE[50] });
    expect(within(rejetee).getByText(tr('ui.trackCodeReview'))).toBeInTheDocument();
  });

  it('le NIVEAU (`…_VERIFIED`) ne décide jamais du statut : PENDING + ORGANIZATION_VERIFIED reste « en attente »', async () => {
    adminQueue.mockResolvedValue({
      data: [demande('ddddd444', 'PENDING', 'ORGANIZATION_VERIFIED'), demande('eeeee555', 'APPROVED', 'PHONE_VERIFIED')],
      meta: { page: 1, limit: 4, total: 2, totalPages: 1 },
    } as never);
    rendre();

    const enAttente = await piste('FARM-DDDDD');
    expect(within(enAttente).getByText('ORGANIZATION_VERIFIED')).toBeInTheDocument(); // niveau affiché à part
    expect(within(enAttente).getByText(tr('ui.enAttente'))).toHaveStyle({ backgroundColor: TERRE[100] });
    expect(within(enAttente).queryByText('OK')).toBeNull();

    const approuvee = await piste('FARM-EEEEE');
    expect(within(approuvee).getByText('PHONE_VERIFIED')).toBeInTheDocument();
    expect(within(approuvee).getByText(tr('common.verified'))).toHaveStyle({ backgroundColor: VERT[100] });
  });
});

describe('Lot B — type de `verificationApi.adminQueue` aligné sur `paginated()`', () => {
  // `tsc --noEmit` ne compile que `src/` (tsconfig.json « include ») : la garde de type
  // est vérifiée ici sur la SOURCE, en plus de la preuve `tsc` documentée au rapport.
  const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
  const endpoints = lire('../src/services/endpoints.ts');
  const types = lire('../src/services/types.ts');

  it('`adminQueue` est typé `Verification[]` ; `VerificationQueue` n’existe plus ; pagination via `meta`', () => {
    expect(endpoints).toMatch(/adminQueue:[^\n]*\n\s*api\.get<Verification\[\]>\('\/admin\/verifications'/);
    expect(endpoints).not.toMatch(/VerificationQueue/);
    expect(types).not.toMatch(/VerificationQueue/);
    // La pagination reste exposée par le type générique du client (non modifié).
    expect(lire('../src/services/http.ts')).toMatch(/export interface RequestResult<T> \{\s*data: T;\s*meta\?: ApiMeta;/);
    expect(types).toMatch(/export interface ApiMeta \{\s*page\?: number;\s*limit\?: number;\s*total\?: number;\s*totalPages\?: number;/);
  });
});
