import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

import { api, http, replay } from '@/services/http';
import { sessionStore } from '@/services/session';
import { RequestError } from '@/services/types';

/**
 * Audit W-H1 / WM-F4 — rejeu après refresh du jeton (401 → refresh rotatif → rejeu).
 *
 * Avant correctif, `replay()` renvoyait `response.data` (l'enveloppe) au lieu de
 * la réponse axios : `request()` lisait alors `enveloppe.data.data` → `undefined`
 * pour TOUTE requête rejouée après expiration du jeton (15 min).
 */

type Appel = { url?: string; authorization?: string };

const reponse = (config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse => ({
  data, status, statusText: String(status), headers: {}, config,
});
const echec = (config: InternalAxiosRequestConfig, status: number, data: unknown) =>
  new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, reponse(config, status, data));

/** Adaptateur de test : 1er appel = 401, puis `suite` (succès ou erreur). */
function adaptateur(appels: Appel[], suite: (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>): AxiosAdapter {
  return async (config) => {
    const authorization = String(config.headers?.Authorization ?? config.headers?.get?.('Authorization') ?? '');
    appels.push({ url: config.url, authorization });
    if (appels.length === 1) throw echec(config, 401, { success: false, message: 'Jeton expiré' });
    return suite(config);
  };
}

const adaptateurOrigine = http.defaults.adapter;

describe('W-H1 — rejeu après refresh du jeton', () => {
  beforeEach(async () => {
    await sessionStore.clear();
    sessionStore.set({ accessToken: 'jeton-expire', refreshToken: 'refresh-1', expiresIn: 900 });
    sessionStore.setRefreshHandler(async () => ({ accessToken: 'jeton-neuf', refreshToken: 'refresh-2', expiresIn: 900 }));
  });
  afterEach(async () => {
    http.defaults.adapter = adaptateurOrigine;
    sessionStore.setRefreshHandler(null);
    await sessionStore.clear();
  });

  it('api.get renvoie les VRAIES données de l’enveloppe après un 401 + refresh', async () => {
    const appels: Appel[] = [];
    http.defaults.adapter = adaptateur(appels, async (config) =>
      reponse(config, 200, { success: true, data: { id: 'ferme-1', name: 'Ferme Kivu' }, meta: { total: 1 } }),
    );

    const resultat = await api.get<{ id: string; name: string }>('/farms/ferme-1');

    expect(resultat.data).toEqual({ id: 'ferme-1', name: 'Ferme Kivu' });
    expect(resultat.meta).toEqual({ total: 1 });
    expect(appels).toHaveLength(2);
    expect(appels[0].authorization).toBe('Bearer jeton-expire');
    // Le rejeu porte le jeton RENOUVELÉ.
    expect(appels[1].authorization).toBe('Bearer jeton-neuf');
  });

  it('replay() renvoie la réponse axios complète (status + enveloppe), pas l’enveloppe seule', async () => {
    const enveloppe = { success: true, data: { ok: true } };
    const config = {
      url: '/me', method: 'get', headers: {},
      adapter: (async (c: InternalAxiosRequestConfig) => reponse(c, 200, enveloppe)) as AxiosAdapter,
    } as unknown as Parameters<typeof replay>[0];

    const resultat = await replay(config);

    expect(resultat.status).toBe(200);
    expect(resultat.data).toEqual(enveloppe);
  });

  it('WM-F4 — une erreur au rejeu (403) est normalisée en RequestError', async () => {
    http.defaults.adapter = adaptateur([], async (config) => {
      throw echec(config, 403, { success: false, message: 'Permission refusée', requestId: 'req-42' });
    });

    const erreur = await api.get('/admin/users').catch((e: unknown) => e);

    expect(erreur).toBeInstanceOf(RequestError);
    expect((erreur as RequestError).status).toBe(403);
    expect((erreur as RequestError).message).toBe('Permission refusée');
  });
});
