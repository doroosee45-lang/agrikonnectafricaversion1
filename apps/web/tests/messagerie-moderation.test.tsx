import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/services/realtime', () => ({ realtime: { disconnect: vi.fn(), connect: vi.fn() } }));
vi.mock('@/features/calls/realtime', () => ({ deconnecterTempsReel: vi.fn(), connecterTempsReel: vi.fn() }));
vi.mock('@/features/calls/CallButton', () => ({ CallButton: () => null }));
vi.mock('@/services/endpoints', () => ({
  authApi: {},
  messagingApi: {
    conversations: vi.fn(),
    contacts: vi.fn(),
    callsHistory: vi.fn(),
    messages: vi.fn(),
    reportMessage: vi.fn(),
    archive: vi.fn(),
  },
}));

import AppMessages from '@/pages/app/Messages';
import {
  composerMotif,
  discussionOuverte,
  libelleDiscussionFermee,
  MOTIF_MAX,
  MOTIF_MIN,
  MOTIFS_SIGNALEMENT,
  peutSignaler,
} from '@/features/messaging/moderation';
import { uiFr } from '@/i18n/ui.fr';
import { messagingApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';

/**
 * AG-02 (audit global V1) — la messagerie est incluse en V1 : signalement d'un
 * message et archivage de la discussion, depuis l'interface Web, sur les routes
 * serveur EXISTANTES (`POST /messaging/messages/:id/report`,
 * `POST /messaging/conversations/:id/archive`, permission `messages.write`).
 */

describe('AG-02 — règles de signalement (module partagé Web / Mobile)', () => {
  it('le motif transmis respecte la validation serveur (5 à 500 caractères) et porte un code stable', () => {
    for (const { code } of MOTIFS_SIGNALEMENT.filter((m) => m.code !== 'AUTRE')) {
      const motif = composerMotif(code);
      expect(motif).not.toBeNull();
      expect(motif!.length).toBeGreaterThanOrEqual(MOTIF_MIN);
      expect(motif!.startsWith(`[${code}] `)).toBe(true);
    }
    expect(composerMotif('SPAM', '  lien   douteux ')).toBe('[SPAM] Spam ou publicité — lien douteux');
    expect(composerMotif('FRAUDE', 'x'.repeat(2000))!.length).toBe(MOTIF_MAX);
  });

  it('« Autre motif » exige une précision d’au moins 5 caractères', () => {
    expect(composerMotif('AUTRE')).toBeNull();
    expect(composerMotif('AUTRE', ' abc ')).toBeNull();
    expect(composerMotif('AUTRE', 'Usurpation')).toBe('[AUTRE] Autre motif — Usurpation');
  });

  it('on ne signale que le message d’un autre, connu du serveur', () => {
    expect(peutSignaler({ senderId: 'u_autre', serverId: 'msg_1' }, 'u_moi')).toBe(true);
    expect(peutSignaler({ senderId: 'u_moi', serverId: 'msg_1' }, 'u_moi')).toBe(false);
    expect(peutSignaler({ senderId: 'u_autre', serverId: null }, 'u_moi')).toBe(false);
    expect(peutSignaler({ senderId: 'u_autre', serverId: 'msg_1' }, undefined)).toBe(false);
  });

  it('seule une discussion OPEN accepte des messages ; bannière pour ARCHIVED et BLOCKED', () => {
    expect(discussionOuverte('OPEN')).toBe(true);
    expect(discussionOuverte('ARCHIVED')).toBe(false);
    expect(discussionOuverte('BLOCKED')).toBe(false);
    expect(libelleDiscussionFermee('OPEN', true)).toBeNull();
    expect(libelleDiscussionFermee('ARCHIVED', true)).toMatch(/archivée/);
    expect(libelleDiscussionFermee('BLOCKED', false)).toMatch(/blocked by moderation/);
  });
});

const conversations = vi.mocked(messagingApi.conversations);
const messages = vi.mocked(messagingApi.messages);
const signaler = vi.mocked(messagingApi.reportMessage);
const archiver = vi.mocked(messagingApi.archive);

const conv = (status = 'OPEN') => ({ id: 'conv_1', subjectType: 'DIRECT', title: 'Coopérative Kivu', status, updatedAt: '2026-12-01T10:00:00.000Z', participants: [] });
const fil = [
  { id: 'msg_autre', senderId: 'u_autre', body: 'Offre douteuse, payez d’avance', attachments: [], createdAt: '2026-12-01T09:00:00.000Z' },
  { id: 'msg_moi', senderId: 'u_moi', body: 'Bonjour', attachments: [], createdAt: '2026-12-01T09:01:00.000Z' },
];

function rendre() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/messages/conv_1']}>
        <Routes>
          <Route path="/messages/:id" element={<AppMessages />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ status: 'authenticated', user: { id: 'u_moi' } as never, permissions: ['messages.read', 'messages.write'] });
  vi.mocked(messagingApi.contacts).mockResolvedValue({ data: { items: [] } } as never);
  vi.mocked(messagingApi.callsHistory).mockResolvedValue({ data: { items: [] } } as never);
  messages.mockResolvedValue({ data: { items: fil } } as never);
});
afterEach(() => cleanup());

describe('AG-02 — interface Web', () => {
  it('« Signaler » n’apparaît que sur le message de l’interlocuteur ; envoi du motif composé, une fois', async () => {
    conversations.mockResolvedValue({ data: { items: [conv()] } } as never);
    signaler.mockResolvedValue({ data: { reported: true } } as never);
    rendre();

    await screen.findByText('Offre douteuse, payez d’avance');
    const boutons = screen.getAllByRole('button', { name: uiFr.messagerieSignaler });
    expect(boutons).toHaveLength(1);

    fireEvent.click(boutons[0]);
    fireEvent.change(screen.getByLabelText(uiFr.messagerieMotif), { target: { value: 'FRAUDE' } });
    fireEvent.click(screen.getByRole('button', { name: uiFr.messagerieEnvoyerSignalement }));

    await waitFor(() => expect(signaler).toHaveBeenCalledTimes(1));
    expect(signaler).toHaveBeenCalledWith('msg_autre', { reason: '[FRAUDE] Fraude ou arnaque' });
    expect(await screen.findByText(uiFr.messagerieSignalementEnvoye)).toBeInTheDocument();
  });

  it('« Autre motif » sans précision : envoi impossible', async () => {
    conversations.mockResolvedValue({ data: { items: [conv()] } } as never);
    rendre();
    await screen.findByText('Offre douteuse, payez d’avance');
    fireEvent.click(screen.getByRole('button', { name: uiFr.messagerieSignaler }));
    fireEvent.change(screen.getByLabelText(uiFr.messagerieMotif), { target: { value: 'AUTRE' } });
    expect(screen.getByRole('button', { name: uiFr.messagerieEnvoyerSignalement })).toBeDisabled();
  });

  it('Archiver : confirmation explicite, puis POST archive sur la discussion active', async () => {
    conversations.mockResolvedValue({ data: { items: [conv()] } } as never);
    archiver.mockResolvedValue({ data: { ...conv('ARCHIVED') } } as never);
    rendre();

    fireEvent.click(await screen.findByRole('button', { name: uiFr.messagerieArchiver }));
    expect(archiver).not.toHaveBeenCalled();
    expect(screen.getByText(uiFr.messagerieArchiverConfirmation)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiFr.messagerieConfirmerArchivage }));
    await waitFor(() => expect(archiver).toHaveBeenCalledWith('conv_1'));
  });

  it('discussion archivée : bannière à la place de la saisie, plus d’archivage proposé', async () => {
    conversations.mockResolvedValue({ data: { items: [conv('ARCHIVED')] } } as never);
    rendre();
    expect(await screen.findByText(/Discussion archivée : plus aucun message/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: uiFr.envoyer })).toBeNull();
    expect(screen.queryByRole('button', { name: uiFr.messagerieArchiver })).toBeNull();
  });

  it('sans `messages.write` : ni signalement ni archivage', async () => {
    useAuthStore.setState({ permissions: ['messages.read'] });
    conversations.mockResolvedValue({ data: { items: [conv()] } } as never);
    rendre();
    await screen.findByText('Offre douteuse, payez d’avance');
    expect(screen.queryByRole('button', { name: uiFr.messagerieSignaler })).toBeNull();
    expect(screen.queryByRole('button', { name: uiFr.messagerieArchiver })).toBeNull();
  });
});
