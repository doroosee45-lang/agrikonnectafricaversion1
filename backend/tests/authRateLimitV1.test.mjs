/**
 * Audit E1 (2026-12-02) — limitation de l'authentification sans blocage des
 * réseaux partagés.
 *
 * Avant : une seule instance `authLimiter` (10 / 15 min / IP en production)
 * pour connexion, renouvellement de session, OTP et MFA. Derrière une IP
 * partagée, quelques personnes bloquaient tout le monde.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

import {
  authLimiter,
  authIdentifiantLimiter,
  authIpLimiter,
  refreshLimiter,
  cleIpEtIdentifiant,
  cleUtilisateur,
  identifiantVise,
} from '../src/middleware/rateLimit.js';
import authRouter from '../src/modules/auth/auth.routes.js';

const req = (body = {}, extra = {}) => ({ ip: '203.0.113.7', body, ...extra });

test('D3 : limiteur global de production à 1 000 requêtes / 15 min / IP (NAT partagé)', async () => {
  const { LIMITE_GLOBALE_PRODUCTION } = await import('../src/middleware/rateLimit.js');
  assert.equal(LIMITE_GLOBALE_PRODUCTION, 1_000);
});

test('E1 : même IP, comptes visés différents → compteurs différents', () => {
  const a = cleIpEtIdentifiant(req({ identifier: 'awa@example.test' }));
  const b = cleIpEtIdentifiant(req({ identifier: 'kofi@example.test' }));
  assert.notEqual(a, b);
});

test('E1 : l’identifiant est normalisé (casse, espaces) et jamais stocké en clair', () => {
  const a = cleIpEtIdentifiant(req({ identifier: '  Awa@Example.TEST ' }));
  const b = cleIpEtIdentifiant(req({ email: 'awa@example.test' }));
  assert.equal(a, b);
  assert.ok(!a.includes('awa'), 'l’identifiant ne doit pas apparaître en clair');
  assert.equal(identifiantVise(req({ tokenHash: 'ABCDEF1234' })), 'abcdef1234');
});

test('E1 : même compte visé depuis deux IP → compteurs différents', () => {
  const a = cleIpEtIdentifiant(req({ identifier: 'awa@example.test' }));
  const b = cleIpEtIdentifiant({ ip: '198.51.100.9', body: { identifier: 'awa@example.test' } });
  assert.notEqual(a, b);
});

test('E1 / M-02 : vérification de code comptée par utilisateur, repli IP sans session', () => {
  assert.equal(cleUtilisateur(req({}, { user: { id: 'u-1' } })), 'user:u-1');
  assert.notEqual(cleUtilisateur(req({}, { user: { id: 'u-1' } })), cleUtilisateur(req({}, { user: { id: 'u-2' } })));
  assert.equal(cleUtilisateur(req()), 'ip:203.0.113.7');
});

const pile = (chemin) => {
  const couche = authRouter.stack.find((l) => l.route?.path === chemin && l.route.methods.post);
  assert.ok(couche, `${chemin} introuvable`);
  return couche.route.stack.map((s) => s.handle);
};

test('E1 : routes publiques → plafond IP puis compteur (IP, compte)', () => {
  for (const chemin of ['/login', '/register', '/verify-email', '/resend-verification', '/forgot-password', '/reset-password']) {
    const handles = pile(chemin);
    assert.ok(handles.includes(authIpLimiter), `${chemin} : authIpLimiter absent`);
    assert.ok(handles.includes(authIdentifiantLimiter), `${chemin} : authIdentifiantLimiter absent`);
    assert.ok(!handles.includes(authLimiter), `${chemin} : l’ancien compteur partagé ne doit plus s’appliquer`);
  }
});

test('E1 : /refresh a son propre limiteur, distinct de la connexion', () => {
  const handles = pile('/refresh');
  assert.ok(handles.includes(refreshLimiter));
  assert.ok(!handles.includes(authLimiter) && !handles.includes(authIdentifiantLimiter));
});

test('E1 / M-02 : codes MFA/OTP → authLimiter monté APRÈS authenticate (comptage par compte)', () => {
  for (const chemin of ['/mfa/confirm', '/mfa/verify', '/mfa/disable', '/verify-phone', '/send-otp']) {
    const handles = pile(chemin);
    const iLimiteur = handles.indexOf(authLimiter);
    assert.ok(iLimiteur > 0, `${chemin} : authLimiter doit suivre authenticate`);
  }
});

test('E1 : deux comptes derrière la même IP ne se bloquent pas mutuellement', async () => {
  const app = express();
  app.use(express.json());
  app.post('/login', authIdentifiantLimiter, (_req, res) => res.json({ ok: true }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const envoyer = (identifier) => fetch(`${base}/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier }),
  });
  try {
    // Hors production le seuil est 1 000 : on épuise le compteur du compte A…
    let bloque = false;
    for (let i = 0; i < 1_005 && !bloque; i += 1) {
      bloque = (await envoyer('compte-a@example.test')).status === 429;
    }
    assert.ok(bloque, 'le compte A doit finir par être limité');
    // … le compte B, même IP, reste servi.
    assert.equal((await envoyer('compte-b@example.test')).status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
