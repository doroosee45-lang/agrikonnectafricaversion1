import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * R-10 — non-divulgation en mode PRODUCTION (unitaire, aucune base).
 * `NODE_ENV` est fixé AVANT le chargement de la configuration (dotenv
 * n'écrase pas une variable déjà posée). Ce test prouve le comportement du
 * code avec `NODE_ENV=production` ; il ne prouve PAS la configuration réelle
 * d'un déploiement.
 */
process.env.NODE_ENV = 'production';
// Exigence de démarrage en production (config/env.js) : valeur FACTICE propre au test.
process.env.PUBLIC_WEB_URL = 'https://agrikonnect.example';
const { Prisma } = await import('@prisma/client');
const { errorHandler } = await import('../src/shared/http/errorHandler.js');
const { env } = await import('../src/config/env.js');

const repondre = (err) => {
  const res = { h: {}, set(k, v) { this.h[k] = v; }, status(s) { this.s = s; return this; }, json(b) { this.b = b; return this; } };
  errorHandler(err, { headers: {}, method: 'POST', originalUrl: '/x', locale: 'fr' }, res, () => {});
  return { status: res.s, brut: JSON.stringify(res.b), corps: res.b };
};

test('R-10 — la configuration chargée est bien « production » (isDev = false)', () => {
  assert.equal(env.isDev, false);
});

test('R-10 — 500 inattendu : ni pile, ni message interne, ni secret', () => {
  const err = new Error('connexion postgres://postgres:motdepasse@hote:5432/db refusée');
  const r = repondre(err);
  assert.equal(r.status, 500);
  assert.equal(r.corps.stack, undefined);
  assert.doesNotMatch(r.brut, /motdepasse|postgres:\/\/|at \w|\.js:\d+/);
});

test('R-10 — erreurs SQL : ni requête, ni SQLSTATE détaillé, ni nom de table dans la réponse', () => {
  const sql = (code, message) => new Prisma.PrismaClientKnownRequestError('Raw query failed. SELECT * FROM profiles WHERE password = ...', { code: 'P2010', clientVersion: '5.22.0', meta: { code, message } });
  for (const err of [sql('42P01', 'relation "secret_table" does not exist'), sql('22012', 'division by zero'), sql('40P01', 'deadlock detected')]) {
    const r = repondre(err);
    assert.equal(r.corps.stack, undefined);
    assert.doesNotMatch(r.brut, /SELECT|profiles|password|secret_table|division by zero|deadlock detected|relation/i);
  }
});
