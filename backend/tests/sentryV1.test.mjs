/**
 * Supervision des erreurs (Sentry) — confidentialité, filtrage et activation.
 * Aucun appel réseau : Sentry n'est jamais initialisé dans ces tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MASQUE,
  nettoyerEvenement,
  nettoyerFilAriane,
  masquerQuery,
  doitSignaler,
} from '../src/shared/observability/sentryScrub.js';
import { ApiError } from '../src/shared/errors/ApiError.js';
import { normaliserErreur } from '../src/shared/http/errorHandler.js';

const execFileAsync = promisify(execFile);
const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Sentry : en-têtes d’authentification, cookies et jetons masqués', () => {
  const e = nettoyerEvenement({
    request: {
      headers: {
        Authorization: 'Bearer eyJ.secret',
        cookie: 'sb=1',
        'x-service-token': 'tok',
        'x-mfa-proof': 'preuve',
        'x-api-key': 'cle',
        'x-organization-id': 'org_1',
        'user-agent': 'navigateur',
      },
      cookies: { sb: '1' },
    },
  });
  for (const h of ['Authorization', 'cookie', 'x-service-token', 'x-mfa-proof', 'x-api-key']) {
    assert.equal(e.request.headers[h], MASQUE, h);
  }
  assert.equal(e.request.headers['x-organization-id'], 'org_1');
  assert.equal(e.request.headers['user-agent'], 'navigateur');
  assert.equal(e.request.cookies, undefined);
});

test('Sentry : mots de passe, jetons et codes masqués dans le corps (objet ou JSON) et la query', () => {
  const corps = { identifier: 'awa@example.test', password: 'MotDePasse!2026', refreshToken: 'r', mfaCode: '123456', code: '9999', countryCode: 'CD', lotCode: 'LOT-CD-1' };
  const e1 = nettoyerEvenement({ request: { data: corps } });
  assert.equal(e1.request.data.password, MASQUE);
  assert.equal(e1.request.data.refreshToken, MASQUE);
  assert.equal(e1.request.data.mfaCode, MASQUE);
  assert.equal(e1.request.data.code, MASQUE);
  assert.equal(e1.request.data.countryCode, 'CD', 'les codes métier restent lisibles');
  assert.equal(e1.request.data.lotCode, 'LOT-CD-1');

  const e2 = nettoyerEvenement({ request: { data: JSON.stringify({ newPassword: 'x', nested: { tokenHash: 'h' } }) } });
  const lu = JSON.parse(e2.request.data);
  assert.equal(lu.newPassword, MASQUE);
  assert.equal(lu.nested.tokenHash, MASQUE);

  assert.equal(masquerQuery('page=1&token=abc&access_token=z'), `page=1&token=${MASQUE}&access_token=${MASQUE}`);
  assert.equal(nettoyerEvenement({ request: { data: 'texte brut' } }).request.data, MASQUE);
});

test('Sentry : utilisateur réduit à son identifiant (ni e-mail, ni IP, ni nom)', () => {
  const e = nettoyerEvenement({ user: { id: 'u-1', email: 'awa@example.test', ip_address: '1.2.3.4', username: 'Awa' } });
  assert.deepEqual(e.user, { id: 'u-1' });
  assert.equal(nettoyerEvenement({ user: { email: 'x@y.z' } }).user, undefined);
});

test('Sentry : fils d’Ariane nettoyés (données et query d’URL)', () => {
  const f = nettoyerFilAriane({ category: 'http', data: { url: 'https://api/x?token=abc&p=1', authorization: 'Bearer y' } });
  assert.equal(f.data.url, `https://api/x?token=${MASQUE}&p=1`);
  assert.equal(f.data.authorization, MASQUE);
});

test('Sentry : seules les erreurs renvoyées en 5xx sont signalées', () => {
  for (const statut of [400, 401, 403, 404, 409, 422, 429]) {
    assert.equal(doitSignaler(new ApiError(statut, 'attendue'), normaliserErreur), false, String(statut));
  }
  assert.equal(doitSignaler(ApiError.internal(), normaliserErreur), true);
  assert.equal(doitSignaler(new Error('panne imprévue'), normaliserErreur), true, 'exception non gérée → 500');
  assert.equal(doitSignaler({ type: 'entity.parse.failed' }, normaliserErreur), false, 'JSON invalide → 400');
});

test('Sentry (vrai SDK, options de production, transport factice) : 5xx seul, une fois, sans fuite', async () => {
  const { stdout } = await execFileAsync('node', [path.join(backendRoot, 'tests', 'fixtures', 'sentryTransportFactice.mjs')], {
    cwd: backendRoot,
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://isolation:isolation@127.0.0.1:1/aucune',
      SUPABASE_URL: 'http://127.0.0.1:1',
      SUPABASE_ANON_KEY: 'valeur-factice-de-test',
      SENTRY_DSN: '',
      DOTENV_CONFIG_PATH: path.join(backendRoot, 'tests', '__aucun_fichier__.env'),
    },
    timeout: 120_000,
  });
  const bilan = JSON.parse(stdout.trim().split('\n').pop());
  assert.deepEqual(bilan.statuts, { '/panne': 500, '/absent': 404, '/conflit': 409, '/limite': 429 });
  assert.equal(bilan.nbEvenements, 1, 'une seule remontée, pour la 500 seulement (pas de doublon par l’intégration Express)');
  assert.deepEqual(bilan.messages, ['panne serveur imprévue']);
  // En-têtes d'authentification : refusés à la source (dataCollection) puis masqués — jamais en clair.
  for (const champ of ['authorization', 'cookie', 'serviceToken']) assert.ok(bilan[champ] === null || bilan[champ] === MASQUE, `${champ} : ${bilan[champ]}`);
  assert.equal(bilan.corpsCollecte, false, 'aucun corps de requête (données personnelles) envoyé');
  assert.equal(bilan.query, `token=${MASQUE}`);
  assert.equal(bilan.variablesLocales, false, 'aucune valeur de variable locale envoyée');
  assert.deepEqual(bilan.fuite, [], 'aucune valeur secrète ni donnée personnelle dans les envois');
});

test('Sentry : sans SENTRY_DSN, aucune initialisation (aucun appel réseau)', async () => {
  const script = "const m = await import('./src/instrument.js'); const S = await import('@sentry/node'); console.log(JSON.stringify({ actif: m.sentryActif, init: S.isInitialized() }));";
  const { stdout } = await execFileAsync('node', ['--input-type=module', '-e', script], {
    cwd: backendRoot,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, SENTRY_DSN: '', DOTENV_CONFIG_PATH: path.join(backendRoot, 'tests', '__aucun_fichier__.env') },
  });
  assert.deepEqual(JSON.parse(stdout.trim().split('\n').pop()), { actif: false, init: false });
});
