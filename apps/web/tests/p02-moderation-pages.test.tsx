import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/services/endpoints', () => ({
  authApi: {},
  reportsApi: { mine: vi.fn() },
  moderationApi: { queue: vi.fn(), detail: vi.fn(), context: vi.fn(), review: vi.fn() },
}));

import AppMyReports from '@/pages/app/MyReports';
import AdminReportQueue from '@/pages/admin/ReportQueue';
import { uiFr } from '@/i18n/ui.fr';
import { moderationApi, reportsApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';

/**
 * P-02 — écrans « Mes signalements » (DN-4.8, DN-8) et file de modération des
 * messages (DN-4.7, § 4.6) : appels des routes décidées, libellés, actions et
 * consultation du contexte uniquement à la demande.
 */

function rendre(element: JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const rapport = (status: string) => ({
  id: 'rep_1', subjectType: 'MESSAGE', subjectId: 'msg_1', reason: 'FRAUD', status,
  createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
  reporterId: 'u_decl', details: 'payez d’avance', moderatorId: null, decision: null, decidedAt: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ status: 'authenticated', user: { id: 'u_mod' } as never, hasAnyRole: () => false } as never);
});
afterEach(() => cleanup());

describe('P-02 — Mes signalements', () => {
  it('affiche les libellés DN-8 ; ESCALATED reste « En cours d’examen » ; aucun détail interne', async () => {
    vi.mocked(reportsApi.mine).mockResolvedValue({ data: [
      { ...rapport('ESCALATED'), id: 'r1' },
      { ...rapport('RESOLVED'), id: 'r2', reason: 'SPAM' },
    ] } as never);
    rendre(<AppMyReports />);
    expect(await screen.findByText('En cours d’examen')).toBeInTheDocument();
    expect(screen.getByText('Signalement traité')).toBeInTheDocument();
    expect(screen.queryByText('ESCALATED')).toBeNull();
    expect(screen.getByText('Fraude ou arnaque')).toBeInTheDocument();
  });

  it('liste vide : message dédié', async () => {
    vi.mocked(reportsApi.mine).mockResolvedValue({ data: [] } as never);
    rendre(<AppMyReports />);
    expect(await screen.findByText(uiFr.mesSignalementsVide)).toBeInTheDocument();
  });
});

describe('P-02 — file de modération des messages', () => {
  it('liste filtrée sur MESSAGE ; détail à l’ouverture ; contexte seulement à la demande', async () => {
    vi.mocked(moderationApi.queue).mockResolvedValue({ data: [rapport('OPEN')] } as never);
    vi.mocked(moderationApi.detail).mockResolvedValue({ data: { ...rapport('OPEN'), evidence: { body: 'Offre douteuse', sentAt: '2026-12-01T09:00:00.000Z' } } } as never);
    vi.mocked(moderationApi.context).mockResolvedValue({ data: { messages: [{ id: 'm0', body: 'Message précédent', createdAt: '2026-12-01T08:00:00.000Z' }] } } as never);
    rendre(<AdminReportQueue />);

    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationOuvrir }));
    expect(vi.mocked(moderationApi.queue).mock.calls[0][0]).toMatchObject({ subjectType: 'MESSAGE', status: 'OPEN' });
    expect(await screen.findByText('Offre douteuse')).toBeInTheDocument();
    expect(moderationApi.context).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: uiFr.moderationContexte }));
    expect(await screen.findByText(/Message précédent/)).toBeInTheDocument();
    expect(moderationApi.context).toHaveBeenCalledWith('rep_1');
  });

  it('OPEN : seule la prise en charge est proposée (QC-5) et part sans saisie', async () => {
    vi.mocked(moderationApi.queue).mockResolvedValue({ data: [rapport('OPEN')] } as never);
    vi.mocked(moderationApi.detail).mockResolvedValue({ data: rapport('OPEN') } as never);
    vi.mocked(moderationApi.review).mockResolvedValue({ data: rapport('REVIEWING') } as never);
    rendre(<AdminReportQueue />);
    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationOuvrir }));
    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationPrendreEnCharge }));
    expect(screen.queryByRole('button', { name: uiFr.moderationResoudre })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: uiFr.moderationValider }));
    await waitFor(() => expect(moderationApi.review).toHaveBeenCalledWith('rep_1', { status: 'REVIEWING' }));
  });

  it('REVIEWING → ESCALATED : justification d’au moins 10 caractères exigée', async () => {
    vi.mocked(moderationApi.queue).mockResolvedValue({ data: [rapport('REVIEWING')] } as never);
    vi.mocked(moderationApi.detail).mockResolvedValue({ data: rapport('REVIEWING') } as never);
    vi.mocked(moderationApi.review).mockResolvedValue({ data: rapport('ESCALATED') } as never);
    rendre(<AdminReportQueue />);
    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationOuvrir }));
    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationTransmettre }));
    const valider = screen.getByRole('button', { name: uiFr.moderationValider });
    fireEvent.change(screen.getByLabelText(/Justification/), { target: { value: 'trop court' } });
    expect(valider).not.toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Justification/), { target: { value: 'court' } });
    expect(valider).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Justification/), { target: { value: 'Récidive, avis administrateur requis' } });
    fireEvent.click(valider);
    await waitFor(() => expect(moderationApi.review).toHaveBeenCalledWith('rep_1', { status: 'ESCALATED', justification: 'Récidive, avis administrateur requis' }));
  });

  it('ESCALATED : aucune action pour un modérateur ; reprise et clôture pour ADMIN (D-3)', async () => {
    vi.mocked(moderationApi.queue).mockResolvedValue({ data: [rapport('ESCALATED')] } as never);
    vi.mocked(moderationApi.detail).mockResolvedValue({ data: rapport('ESCALATED') } as never);
    const vue = rendre(<AdminReportQueue />);
    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationOuvrir }));
    expect(await screen.findByText(uiFr.moderationAucuneAction)).toBeInTheDocument();
    vue.unmount();

    useAuthStore.setState({ hasAnyRole: (r: string[]) => r.includes('ADMIN') } as never);
    rendre(<AdminReportQueue />);
    fireEvent.click(await screen.findByRole('button', { name: uiFr.moderationOuvrir }));
    expect(await screen.findByRole('button', { name: uiFr.moderationReprendre })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uiFr.moderationResoudre })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: uiFr.moderationTransmettre })).toBeNull();
  });
});
