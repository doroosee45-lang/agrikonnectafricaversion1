import test from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { errorHandler } from '../src/shared/http/errorHandler.js';

/**
 * Revue DB-RC1 — classement des erreurs Prisma/PostgreSQL liées aux verrous et
 * au pool. Unitaire (aucune base). La forme réelle de l'erreur `lock_timeout`
 * (P2010, meta.code = 55P03) est mesurée par le test e2e DB-RC1.
 */
const classer = (err) => {
  const res = { h: {}, set(k, v) { this.h[k] = v; }, status(s) { this.s = s; return this; }, json(b) { this.b = b; return this; } };
  errorHandler(err, { headers: {}, method: 'GET', originalUrl: '/test', locale: 'fr' }, res, () => {});
  return { status: res.s, code: res.b?.code, retryAfter: res.h['Retry-After'] ?? null };
};
const connue = (code, message, meta) => new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: '5.22.0', meta });

test('verrou non obtenu (P2010, SQLSTATE 55P03) → 503 DB_LOCK_TIMEOUT, Retry-After 1', () => {
  assert.deepEqual(classer(connue('P2010', 'Raw query failed. Code: `55P03`', { code: '55P03', message: 'ERROR: canceling statement due to lock timeout' })), { status: 503, code: 'DB_LOCK_TIMEOUT', retryAfter: '1' });
});

test('sans meta.code : seul le texte EXACT de PostgreSQL est reconnu', () => {
  assert.equal(classer(connue('P2010', 'ERROR: canceling statement due to lock timeout', undefined)).code, 'DB_LOCK_TIMEOUT');
  assert.notEqual(classer(connue('P2010', 'la valeur « lock timeout » est déjà prise', undefined)).code, 'DB_LOCK_TIMEOUT');
});

test('aucune autre erreur SQL n’est prise pour un verrou, même si son message contient « lock timeout »', () => {
  for (const sqlstate of ['23505', '23503', '40P01', '57014', '42P01']) {
    const r = classer(connue('P2010', 'Raw query failed', { code: sqlstate, message: 'texte contenant lock timeout' }));
    assert.notEqual(r.code, 'DB_LOCK_TIMEOUT', sqlstate);
    // D6 : 40P01 et 57014 sont désormais réessayables (503 + Retry-After) ; les erreurs
    // d'intégrité ou de schéma (23505, 23503, 42P01) ne le sont jamais.
    if (['23505', '23503', '42P01'].includes(sqlstate)) assert.equal(r.retryAfter, null, sqlstate);
  }
});

test('pool : P2024 et P2028 « Unable to start » → 503 DB_POOL_EXHAUSTED, Retry-After 2 ; P2028 expirée → 503 (décision D6, avant : 422)', () => {
  assert.deepEqual(classer(connue('P2024', 'Timed out fetching a new connection', {})), { status: 503, code: 'DB_POOL_EXHAUSTED', retryAfter: '2' });
  assert.deepEqual(classer(connue('P2028', 'Transaction API error: Unable to start a transaction in the given time.', {})), { status: 503, code: 'DB_POOL_EXHAUSTED', retryAfter: '2' });
  // D6 : une transaction expirée est annulée par PostgreSQL : indisponibilité temporaire, pas une requête invalide.
  assert.deepEqual(classer(connue('P2028', 'Transaction API error: Transaction already closed', {})), { status: 503, code: 'DB_TRANSACTION_TIMEOUT', retryAfter: '2' });
});

test('verrous.js — la valeur littérale de `lock_timeout` est égale à DELAI_ATTENTE_VERROU (aucune dérive)', async () => {
  const { readFile } = await import('node:fs/promises');
  const { DELAI_ATTENTE_VERROU } = await import('../src/shared/verrous.js');
  const source = await readFile(new URL('../src/shared/verrous.js', import.meta.url), 'utf8');
  const litteral = source.match(/SET LOCAL lock_timeout = '([^']+)'/)?.[1];
  assert.equal(litteral, DELAI_ATTENTE_VERROU);
});
