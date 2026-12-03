import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/services/realtime', () => ({ realtime: { disconnect: vi.fn(), connect: vi.fn() } }));
vi.mock('@/features/calls/realtime', () => ({ deconnecterTempsReel: vi.fn(), connecterTempsReel: vi.fn() }));
vi.mock('@/services/endpoints', () => ({
  authApi: {},
  verificationApi: { adminQueue: vi.fn() },
  adminApi: { moderateOperation: vi.fn() },
}));

import AdminVerifications from '@/pages/admin/Verifications';
import { CLES_A_INVALIDER, TEXTES } from '@/lib/decision-verification';
import { adminApi, verificationApi } from '@/services/endpoints';
import { RequestError } from '@/services/types';
import { useAuthStore } from '@/store/auth';

/**
 * Levée du bloquant R1 (VER-03) — écran Web de revue des demandes de
 * vérification. Contrat réel : `GET /admin/verifications` renvoie le TABLEAU
 * dans `data` ; la décision passe par
 * `POST /admin/operations/verification/:id/moderate` (D-R1-1).
 */

const demande = (id: string, status = 'PENDING') => ({
  id,
  subjectType: 'FARM',
  subjectId: `farm_${id}`,
  organizationId: `org_${id}`,
  level: 'PROFILE_VERIFIED',
  status,
  reason: status === 'PENDING' ? null : 'Documents conformes',
  reviewedBy: null,
  reviewedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  documents: [{ verificationId: id, documentId: `doc_${id}`, document: { id: `doc_${id}`, name: `Titre foncier ${id}.pdf`, category: 'LAND', mimeType: 'application/pdf' } }],
});

const adminQueue = vi.mocked(verificationApi.adminQueue);
const moderer = vi.mocked(adminApi.moderateOperation);

/** Réponse EXACTE du client HTTP pour `paginated()` : `data` = tableau, `meta` = pagination. */
const fileDe = (...demandes: ReturnType<typeof demande>[]) =>
  Promise.resolve({ data: demandes, meta: { page: 1, limit: 100, total: demandes.length, totalPages: 1 } }) as never;

let client: QueryClient;

function rendre() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdminVerifications />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const bouton = (nom: string, racine: HTMLElement = document.body) => within(racine).getByRole('button', { name: nom });
const saisirMotif = (carte: HTMLElement, valeur: string) =>
  // `exact: false` : le rappel de règle affiché sous le champ fait partie du libellé.
  fireEvent.change(within(carte).getByLabelText(TEXTES.motif.fr, { exact: false }), { target: { value: valeur } });

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ status: 'authenticated', permissions: ['admin.users', 'verifications.review'] });
});
afterEach(() => cleanup());

describe('R1 / VER-03 — file de vérification Web', () => {
  it('T1 — affiche les demandes du contrat réel (`data` = tableau) ; régression si le client relit `data.items`', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a'), demande('ver_b')));
    rendre();

    expect(await screen.findAllByTestId('demande-verification')).toHaveLength(2);
    expect(screen.getByText('FARM · farm_ver_a')).toBeInTheDocument();
    expect(screen.getByText('Titre foncier ver_a.pdf')).toBeInTheDocument();
    expect(screen.getByText(`${TEXTES.total.fr} : 2`)).toBeInTheDocument();
    // File par défaut : demandes en attente (le backend filtre aussi sur PENDING sans paramètre).
    expect(adminQueue).toHaveBeenCalledWith({ status: 'PENDING', limit: 100 });
  });

  it('T1 — le filtre de statut interroge la file avec le statut choisi', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    rendre();
    await screen.findAllByTestId('demande-verification');

    fireEvent.click(bouton(TEXTES.REJECTED.fr));
    await waitFor(() => expect(adminQueue).toHaveBeenCalledWith({ status: 'REJECTED', limit: 100 }));
  });
});

describe('R1 / VER-03 — décision Web', () => {
  it('T2 + T7 — Approuver : POST operations exact, une seule fois, puis invalidation file + compteurs', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    moderer.mockReturnValue(Promise.resolve({ data: { entity: 'verification', id: 'ver_a', decision: 'approve', notified: true } }) as never);
    rendre();
    const [carte] = await screen.findAllByTestId('demande-verification');
    const invalidation = vi.spyOn(client, 'invalidateQueries');

    saisirMotif(carte, '  Documents conformes  ');
    fireEvent.click(bouton(TEXTES.approuver.fr, carte));
    expect(within(carte).getByText(TEXTES.confirmerApprobation.fr)).toBeInTheDocument();
    const confirmer = bouton(TEXTES.confirmer.fr, carte);
    fireEvent.click(confirmer);
    fireEvent.click(confirmer); // double clic : ignoré pendant l'envoi

    await waitFor(() => expect(screen.getByTestId('retour-decision')).toHaveTextContent(TEXTES.enregistreeNotifiee.fr));
    expect(moderer).toHaveBeenCalledTimes(1);
    expect(moderer).toHaveBeenCalledWith('verification', 'ver_a', { decision: 'approve', reason: 'Documents conformes' });
    for (const cle of CLES_A_INVALIDER) expect(invalidation).toHaveBeenCalledWith({ queryKey: [...cle] });
  });

  it('T2 — Refuser : corps { decision: "reject", reason }', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    moderer.mockReturnValue(Promise.resolve({ data: { notified: false } }) as never);
    rendre();
    const [carte] = await screen.findAllByTestId('demande-verification');

    saisirMotif(carte, 'Pièce illisible');
    fireEvent.click(bouton(TEXTES.refuser.fr, carte));
    fireEvent.click(bouton(TEXTES.confirmer.fr, carte));

    await waitFor(() => expect(moderer).toHaveBeenCalledWith('verification', 'ver_a', { decision: 'reject', reason: 'Pièce illisible' }));
    // `notified: false` : la décision est enregistrée, sans prétendre à une remise.
    expect(await screen.findByText(TEXTES.enregistreeSansDestinataire.fr)).toBeInTheDocument();
  });

  it('T3 — motif local invalide : boutons inactifs, aucune requête', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    rendre();
    const [carte] = await screen.findAllByTestId('demande-verification');

    expect(bouton(TEXTES.approuver.fr, carte)).toBeDisabled(); // motif vide
    expect(bouton(TEXTES.refuser.fr, carte)).toBeDisabled();
    saisirMotif(carte, 'ok'); // 2 caractères
    expect(bouton(TEXTES.approuver.fr, carte)).toBeDisabled();
    saisirMotif(carte, 'abcd'); // 4 caractères : approuver oui (≥ 3), refuser non (≥ 5)
    expect(bouton(TEXTES.approuver.fr, carte)).toBeEnabled();
    expect(bouton(TEXTES.refuser.fr, carte)).toBeDisabled();
    fireEvent.click(bouton(TEXTES.refuser.fr, carte));
    expect(moderer).not.toHaveBeenCalled();
  });

  it('T4 — aucune action sur une demande traitée, ni sans `verifications.review` (K-7) ; jamais de « Suspendre »', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a'), demande('ver_b', 'APPROVED')));
    rendre();
    const cartes = await screen.findAllByTestId('demande-verification');

    expect(within(cartes[0]).getByTestId('actions-decision')).toBeInTheDocument();
    expect(within(cartes[1]).queryByTestId('actions-decision')).toBeNull();
    expect(screen.queryByRole('button', { name: /suspend/i })).toBeNull();
    cleanup();

    // K-7 : `admin.users` seule ne donne plus le droit de décider.
    useAuthStore.setState({ permissions: ['admin.users'] });
    rendre();
    await screen.findAllByTestId('demande-verification');
    expect(screen.queryByTestId('actions-decision')).toBeNull();
    cleanup();

    // K-7 : `verifications.review` seule suffit (ADMIN, SUPER_ADMIN — DM-3).
    useAuthStore.setState({ permissions: ['verifications.review'] });
    rendre();
    await screen.findAllByTestId('demande-verification');
    expect(screen.getAllByTestId('actions-decision').length).toBeGreaterThan(0);
  });

  it('T5 — 409 : message « déjà traitée » et file relue', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    moderer.mockRejectedValue(new RequestError(409, 'Cette demande a déjà été traitée'));
    rendre();
    const [carte] = await screen.findAllByTestId('demande-verification');
    const invalidation = vi.spyOn(client, 'invalidateQueries');

    saisirMotif(carte, 'Documents conformes');
    fireEvent.click(bouton(TEXTES.approuver.fr, carte));
    fireEvent.click(bouton(TEXTES.confirmer.fr, carte));

    expect(await screen.findByRole('alert')).toHaveTextContent('Cette demande a déjà été traitée : la file a été actualisée.');
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ['verifications'] });
    await waitFor(() => expect(adminQueue.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('T6 — 403 (instruction par un tiers) : le message du serveur est affiché, la file n’est pas relue', async () => {
    const tiers = "Une demande de vérification est instruite par un tiers : l'organisation demandeuse ne peut pas statuer sur son propre dossier";
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    moderer.mockRejectedValue(new RequestError(403, tiers));
    rendre();
    const [carte] = await screen.findAllByTestId('demande-verification');
    const invalidation = vi.spyOn(client, 'invalidateQueries');

    saisirMotif(carte, 'Pièce illisible');
    fireEvent.click(bouton(TEXTES.refuser.fr, carte));
    fireEvent.click(bouton(TEXTES.confirmer.fr, carte));

    expect(await screen.findByRole('alert')).toHaveTextContent(tiers);
    expect(invalidation).not.toHaveBeenCalled();
  });

  it('T6 — 422 et réseau (statut 0) : messages dédiés', async () => {
    adminQueue.mockReturnValue(fileDe(demande('ver_a')));
    moderer.mockRejectedValueOnce(new RequestError(422, 'Motif requis (3 caractères minimum)'));
    rendre();
    const [carte] = await screen.findAllByTestId('demande-verification');

    saisirMotif(carte, 'Conforme');
    fireEvent.click(bouton(TEXTES.approuver.fr, carte));
    fireEvent.click(bouton(TEXTES.confirmer.fr, carte));
    expect(await screen.findByRole('alert')).toHaveTextContent('Motif requis (3 caractères minimum)');

    moderer.mockRejectedValueOnce(new RequestError(0, 'Network Error'));
    fireEvent.click(bouton(TEXTES.approuver.fr, carte));
    fireEvent.click(bouton(TEXTES.confirmer.fr, carte));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Connexion impossible : la décision n’a pas été envoyée.'));
  });
});
