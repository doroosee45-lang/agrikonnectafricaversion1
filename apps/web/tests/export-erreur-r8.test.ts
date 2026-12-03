import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

import { lireCorpsErreur } from '@/lib/corps-erreur';
import { adminApi } from '@/services/endpoints';
import { api, http } from '@/services/http';
import { sessionStore } from '@/services/session';
import { RequestError } from '@/services/types';

/**
 * Audit R8 (Lot C, Phase 2 V1) — exports CSV demandés en `responseType: 'text'`.
 *
 * Avant correctif : le corps d'erreur JSON arrivait en CHAÎNE, `toRequestError`
 * lisait `"…".message` → `undefined` : message générique d'axios affiché et
 * `requestId` perdu (`ErrorState showRequestId` n'avait rien à montrer).
 */

const reponse = (config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse => ({
  data, status, statusText: String(status), headers: {}, config,
});
const echec = (config: InternalAxiosRequestConfig, status: number, data: unknown) =>
  new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null, reponse(config, status, data));

const adaptateurOrigine = http.defaults.adapter;
const corpsServeur = JSON.stringify({
  success: false,
  message: 'Export réservé aux administrateurs',
  requestId: 'req-r8-1',
  details: { limite: 1 },
});

async function erreurDe(promesse: Promise<unknown>): Promise<RequestError> {
  try {
    await promesse;
  } catch (erreur) {
    return erreur as RequestError;
  }
  throw new Error('la requête aurait dû échouer');
}

describe('R8 — lireCorpsErreur (module pur partagé Web/Mobile)', () => {
  it('relit un corps JSON reçu en chaîne', () => {
    expect(lireCorpsErreur(corpsServeur)).toMatchObject({ message: 'Export réservé aux administrateurs', requestId: 'req-r8-1' });
  });
  it('accepte les espaces autour du JSON', () => {
    expect(lireCorpsErreur(`  ${corpsServeur}\n`)).toMatchObject({ requestId: 'req-r8-1' });
  });
  it('garde un objet tel quel', () => {
    const corps = { message: 'm', requestId: 'r' };
    expect(lireCorpsErreur(corps)).toBe(corps);
  });
  it('renvoie {} pour un texte non JSON, un JSON invalide, un tableau, un scalaire ou un vide', () => {
    for (const valeur of ['<html>502 Bad Gateway</html>', '{pas du json', '[1,2]', [1, 2], 42, null, undefined, '']) {
      expect(lireCorpsErreur(valeur)).toEqual({});
    }
  });
});

describe('R8 — erreurs des exports CSV (client HTTP réel, adaptateur simulé)', () => {
  beforeEach(async () => {
    await sessionStore.clear();
    sessionStore.set({ accessToken: 'jeton', refreshToken: 'refresh', expiresIn: 900 });
  });
  afterEach(async () => {
    http.defaults.adapter = adaptateurOrigine;
    await sessionStore.clear();
  });

  it('exportFarmsCsv : 403 en texte → message serveur, requestId et détails conservés', async () => {
    http.defaults.adapter = (async (config) => { throw echec(config, 403, corpsServeur); }) as AxiosAdapter;

    const erreur = await erreurDe(adminApi.exportFarmsCsv());

    expect(erreur).toBeInstanceOf(RequestError);
    expect(erreur.status).toBe(403);
    expect(erreur.message).toBe('Export réservé aux administrateurs');
    expect(erreur.requestId).toBe('req-r8-1');
    expect(erreur.details).toEqual({ limite: 1 });
  });

  it('auditExport : 429 en texte → message serveur et requestId conservés', async () => {
    const corps = JSON.stringify({ success: false, message: 'Trop de requêtes', requestId: 'req-r8-2' });
    http.defaults.adapter = (async (config) => { throw echec(config, 429, corps); }) as AxiosAdapter;

    const erreur = await erreurDe(adminApi.auditExport({ format: 'csv' }));

    expect(erreur.status).toBe(429);
    expect(erreur.message).toBe('Trop de requêtes');
    expect(erreur.requestId).toBe('req-r8-2');
  });

  it('corps non JSON (page HTML d’un proxy) → comportement antérieur : message d’axios, pas de requestId', async () => {
    http.defaults.adapter = (async (config) => { throw echec(config, 502, '<html>502 Bad Gateway</html>'); }) as AxiosAdapter;

    const erreur = await erreurDe(adminApi.exportFarmsCsv());

    expect(erreur.status).toBe(502);
    expect(erreur.message).toBe('Request failed with status code 502');
    expect(erreur.requestId).toBeNull();
  });

  it('succès : le CSV est renvoyé brut, sans transformation', async () => {
    const csv = 'id;nom\n"{1}";Ferme Kivu\n';
    http.defaults.adapter = (async (config) => reponse(config, 200, csv)) as AxiosAdapter;

    await expect(adminApi.exportFarmsCsv()).resolves.toBe(csv);
  });

  it('non-régression : une erreur JSON ordinaire (objet) est inchangée', async () => {
    http.defaults.adapter = (async (config) => {
      throw echec(config, 422, { success: false, message: 'Données invalides', requestId: 'req-r8-3', errors: [{ field: 'name', message: 'requis' }] });
    }) as AxiosAdapter;

    const erreur = await erreurDe(api.get('/farms'));

    expect(erreur.status).toBe(422);
    expect(erreur.message).toBe('Données invalides');
    expect(erreur.requestId).toBe('req-r8-3');
    expect(erreur.fields).toEqual([{ field: 'name', message: 'requis' }]);
  });
});
