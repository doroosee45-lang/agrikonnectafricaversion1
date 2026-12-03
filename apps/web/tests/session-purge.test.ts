import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosAdapter } from 'axios';

vi.mock('@/services/realtime', () => ({ realtime: { disconnect: vi.fn(), connect: vi.fn() } }));
vi.mock('@/features/calls/realtime', () => ({ deconnecterTempsReel: vi.fn(), connecterTempsReel: vi.fn() }));

import { deconnecterTempsReel } from '@/features/calls/realtime';
import { getActiveOrganizationId, setActiveOrganizationId } from '@/lib/redirects';
import { api, http } from '@/services/http';
import { changerOrganisationActive, organisationActiveValide } from '@/services/organisationActive';
import { queryClient } from '@/services/query';
import { realtime } from '@/services/realtime';
import { CLES_SESSION, sessionStore } from '@/services/session';
import { purgerSessionLocale, useAuthStore } from '@/store/auth';

/**
 * Audit W-H2 — sur un poste partagé, rien du compte précédent ne survit à la
 * déconnexion ou à l'expiration de session : cache React Query, organisation
 * active (`X-Organization-Id`), sockets temps réel, jetons.
 * Audit WM-M1 — les jetons ne vivent que dans `sessionStorage`.
 */

const ORG_A = 'org-compte-a-0000000001';
const adaptateurOrigine = http.defaults.adapter;

function etatDuCompteA() {
  sessionStore.set({ accessToken: 'jeton-a', refreshToken: 'refresh-a', expiresIn: 900 });
  setActiveOrganizationId(ORG_A);
  queryClient.setQueryData(['farms', 'list', {}], [{ id: 'ferme-du-compte-a' }]);
  queryClient.setQueryData(['me'], { user: { id: 'compte-a' } });
}

function expectPurgeComplete() {
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  expect(getActiveOrganizationId()).toBeNull();
  expect(sessionStore.accessToken).toBeNull();
  expect(sessionStore.refreshToken).toBeNull();
  expect(realtime.disconnect).toHaveBeenCalled();
  expect(deconnecterTempsReel).toHaveBeenCalled();
  for (const cle of CLES_SESSION) {
    expect(sessionStorage.getItem(cle)).toBeNull();
    expect(localStorage.getItem(cle)).toBeNull();
  }
}

describe('W-H2 — purge locale de session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    queryClient.clear();
  });
  afterEach(() => {
    http.defaults.adapter = adaptateurOrigine;
  });

  it('WM-M1 — les jetons sont écrits dans sessionStorage, jamais dans localStorage', () => {
    etatDuCompteA();
    const valeurs = Object.values({ ...sessionStorage });
    expect(valeurs).toContain('jeton-a');
    expect(Object.values({ ...localStorage })).not.toContain('jeton-a');
    expect(Object.values({ ...localStorage })).not.toContain('refresh-a');
  });

  it('purgerSessionLocale vide le cache, l’organisation active, les sockets et les jetons', async () => {
    etatDuCompteA();
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);

    await purgerSessionLocale();

    expectPurgeComplete();
  });

  it('logout() purge tout, même si le serveur est injoignable', async () => {
    etatDuCompteA();
    http.defaults.adapter = (async (config) => {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    }) as AxiosAdapter;

    await useAuthStore.getState().logout();

    expectPurgeComplete();
    expect(useAuthStore.getState().status).toBe('anonymous');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('session expirée (401 sans refresh possible) → même purge complète', async () => {
    etatDuCompteA();
    sessionStore.setRefreshHandler(async () => null); // refresh refusé par le serveur
    http.defaults.adapter = (async (config) => {
      throw new AxiosError('HTTP 401', 'ERR_BAD_REQUEST', config, null, {
        data: { success: false, message: 'Session expirée' }, status: 401, statusText: '401', headers: {}, config,
      });
    }) as AxiosAdapter;

    await expect(api.get('/farms')).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => expect(queryClient.getQueryCache().getAll()).toHaveLength(0));

    expectPurgeComplete();
  });

  it('une organisation mémorisée par un AUTRE compte est ignorée puis effacée', () => {
    setActiveOrganizationId(ORG_A);
    expect(organisationActiveValide([{ id: 'org-compte-b-0000000002' }])).toBeNull();
    expect(getActiveOrganizationId()).toBeNull();

    setActiveOrganizationId(ORG_A);
    expect(organisationActiveValide([{ id: ORG_A }])).toBe(ORG_A);
    expect(getActiveOrganizationId()).toBe(ORG_A);
  });

  it('WM-M4 — changer d’organisation invalide tout le cache', () => {
    const invalidation = vi.spyOn(queryClient, 'invalidateQueries');
    changerOrganisationActive('org-b-0000000002');
    expect(getActiveOrganizationId()).toBe('org-b-0000000002');
    expect(invalidation).toHaveBeenCalledWith();
    invalidation.mockRestore();
  });
});
