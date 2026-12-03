/**
 * Audit M-11 (fail-safe) — panne PostgreSQL du magasin de limitation :
 * repli automatique sur le magasin mémoire, jamais de requête laissée passer.
 */
import './helpers/pinTestEnv.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import rateLimit from 'express-rate-limit';

import { MagasinPartageAvecRepli, PostgresRateLimitStore } from '../src/middleware/rateLimitStore.js';

/** Client Prisma factice dont chaque requête échoue comme une base coupée. */
const baseCoupee = () => {
  const erreur = () => Promise.reject(Object.assign(new Error("Can't reach database server at db:5432"), { code: 'P1001' }));
  return { $queryRaw: erreur, $executeRaw: erreur };
};

/** Mini-API protégée par un limiteur de 3 requêtes / minute sur ce magasin. */
const monter = async (store) => {
  const app = express();
  app.post('/login', rateLimit({ windowMs: 60_000, limit: 3, store, passOnStoreError: false, standardHeaders: 'draft-7', legacyHeaders: false }), (_req, res) => res.json({ ok: true }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const url = `http://127.0.0.1:${server.address().port}/login`;
  return { appeler: () => fetch(url, { method: 'POST' }).then((r) => r.status), fermer: () => new Promise((r) => server.close(r)) };
};

test('M-11 : base coupée → repli mémoire, le plafond reste appliqué (429), une seule alerte', async () => {
  const alertes = [];
  const store = new MagasinPartageAvecRepli('authLimiter', {
    principal: new PostgresRateLimitStore('authLimiter', baseCoupee()),
    alerter: (erreur) => alertes.push(erreur),
  });
  const api = await monter(store);
  try {
    const statuts = [];
    for (let i = 0; i < 6; i += 1) statuts.push(await api.appeler());
    assert.deepEqual(statuts, [200, 200, 200, 429, 429, 429], 'fail-safe : la 4e tentative est bloquée malgré la panne');
    assert.equal(store.appelsEnRepli, 6, 'chaque appel a été compté par le repli');
    assert.equal(alertes.length, 1, 'alerte limitée à une par minute et par limiteur');
    assert.equal(alertes[0].code, 'P1001');
  } finally {
    store.shutdown();
    await api.fermer();
  }
});

test('M-11 : sans repli, une base coupée ne laisse jamais passer la requête', async () => {
  // Contre-épreuve : le magasin PostgreSQL seul, passOnStoreError=false → erreur (500), pas d'accès libre.
  const api = await monter(new PostgresRateLimitStore('nu', baseCoupee()));
  try {
    assert.equal(await api.appeler(), 500);
  } finally {
    await api.fermer();
  }
});

test('M-11 : base disponible → le magasin principal est utilisé, aucun repli', async () => {
  let n = 0;
  const principal = {
    init() {},
    increment: async () => ({ totalHits: (n += 1), resetTime: new Date(Date.now() + 60_000) }),
    decrement: async () => {},
    resetKey: async () => {},
  };
  const alertes = [];
  const store = new MagasinPartageAvecRepli('siteContactLimiter', { principal, alerter: (e) => alertes.push(e) });
  const api = await monter(store);
  try {
    assert.deepEqual([await api.appeler(), await api.appeler(), await api.appeler(), await api.appeler()], [200, 200, 200, 429]);
    assert.equal(store.appelsEnRepli, 0);
    assert.equal(alertes.length, 0);
  } finally {
    store.shutdown();
    await api.fermer();
  }
});
