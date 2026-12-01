import test from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { ZodError, z } from 'zod';
import { ApiError } from '../src/shared/errors/ApiError.js';

// Environnement non « development » : la pile n'est renvoyée qu'en développement
// (`env.isDev`). Fixé AVANT le chargement de la configuration (dotenv ne l'écrase pas).
process.env.NODE_ENV = 'test';
const { errorHandler } = await import('../src/shared/http/errorHandler.js');

/**
 * D6 — classification centralisée des erreurs (unitaire, aucune base).
 * Les formes réelles des erreurs PostgreSQL derrière Prisma 5.22 (P2010 +
 * meta.code) sont mesurées en e2e (DB-RC1) ; ici, chaque cas du tableau D6.
 */
const classer = (err) => {
  const res = { h: {}, set(k, v) { this.h[k] = v; }, status(s) { this.s = s; return this; }, json(b) { this.b = b; return this; } };
  errorHandler(err, { headers: {}, method: 'POST', originalUrl: '/test', locale: 'fr' }, res, () => {});
  return { status: res.s, code: res.b?.code, retryAfter: res.h['Retry-After'] ?? null, body: res.b };
};
const connue = (code, message = 'erreur', meta = {}) => new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: '5.22.0', meta });
const sql = (sqlstate, message = 'Raw query failed') => connue('P2010', message, { code: sqlstate, message: `ERROR: ${message}` });
const zodErreur = () => {
  try { z.object({ a: z.string() }).parse({}); } catch (e) { return e; }
  return null;
};

const CAS = [
  ['P1001 base injoignable', connue('P1001', 'Cannot reach database server'), 503, 'DB_UNAVAILABLE', '5'],
  ['P1002 délai de connexion', connue('P1002'), 503, 'DB_UNAVAILABLE', '5'],
  ['InitializationError (P1001)', new Prisma.PrismaClientInitializationError('Cannot reach database server', '5.22.0', 'P1001'), 503, 'DB_UNAVAILABLE', '5'],
  ['P1017 connexion perdue en cours (issue inconnue)', connue('P1017'), 503, 'DB_CONNECTION_LOST', null],
  ['P1008 délai d’opération (issue inconnue)', connue('P1008'), 503, 'DB_CONNECTION_LOST', null],
  ['40P01 interblocage', sql('40P01', 'deadlock detected'), 503, 'DB_DEADLOCK', '1'],
  ['40001 sérialisation', sql('40001'), 503, 'DB_SERIALIZATION_FAILURE', '1'],
  ['P2034 conflit d’écriture Prisma', connue('P2034'), 503, 'DB_DEADLOCK', '1'],
  ['57014 délai d’instruction', sql('57014', 'canceling statement due to statement timeout'), 503, 'DB_STATEMENT_TIMEOUT', '5'],
  ['55P03 verrou non obtenu', sql('55P03', 'canceling statement due to lock timeout'), 503, 'DB_LOCK_TIMEOUT', '1'],
  ['57P03 arrêt ou démarrage du serveur', sql('57P03'), 503, 'DB_UNAVAILABLE', '5'],
  ['08006 échec de connexion (classe 08)', sql('08006'), 503, 'DB_UNAVAILABLE', '5'],
  ['53300 trop de connexions (classe 53)', sql('53300'), 503, 'DB_UNAVAILABLE', '5'],
  ['P2024 pool épuisé', connue('P2024'), 503, 'DB_POOL_EXHAUSTED', '2'],
  ['P2028 Unable to start', connue('P2028', 'Transaction API error: Unable to start a transaction in the given time.'), 503, 'DB_POOL_EXHAUSTED', '2'],
  ['P2028 transaction expirée', connue('P2028', 'Transaction API error: Transaction already closed: A commit cannot be executed on an expired transaction.'), 503, 'DB_TRANSACTION_TIMEOUT', '2'],
  ['P2028 autre libellé', connue('P2028', 'Transaction API error: Transaction not found.'), 503, 'DB_TRANSACTION_TIMEOUT', '2'],
  ['P2010 23505 doublon', sql('23505'), 409, 'CONFLICT', null],
  ['P2010 23503 référence', sql('23503'), 422, 'VALIDATION_ERROR', null],
  ['P2010 22012 donnée invalide', sql('22012', 'division by zero'), 422, 'VALIDATION_ERROR', null],
  ['P2010 SQLSTATE inconnu (42P01)', sql('42P01'), 500, 'INTERNAL_ERROR', null],
  ['P2010 sans SQLSTATE, texte quelconque', connue('P2010', 'Raw query failed', {}), 500, 'INTERNAL_ERROR', null],
  ['P2010 23505 dont le texte contient « lock timeout »', sql('23505', 'value (lock timeout) already exists'), 409, 'CONFLICT', null],
  ['P2002 contrainte unique', connue('P2002', 'Unique', { target: ['email'] }), 409, 'CONFLICT', null],
  ['P2025 introuvable', connue('P2025'), 404, 'NOT_FOUND', null],
  ['P2000 valeur trop longue (erreur de requête)', connue('P2000'), 422, 'VALIDATION_ERROR', null],
  ['Erreur métier permanente (ApiError 409)', ApiError.conflict('Ce rôle est déjà attribué'), 409, 'CONFLICT', null],
  ['Validation Zod', zodErreur(), 422, 'VALIDATION_ERROR', null],
  ['Permission (403)', ApiError.forbidden('Accès refusé'), 403, 'FORBIDDEN', null],
  ['Authentification (401)', ApiError.unauthorized(), 401, 'UNAUTHORIZED', null],
  ['Erreur JavaScript inattendue', new Error('boom secret=abc'), 500, 'INTERNAL_ERROR', null],
];

for (const [nom, err, status, code, retryAfter] of CAS) {
  test(`D6 — ${nom} → ${status} ${code}${retryAfter ? `, Retry-After ${retryAfter}` : ', sans Retry-After'}`, () => {
    const r = classer(err);
    assert.equal(r.status, status, nom);
    assert.equal(r.code, code, nom);
    assert.equal(r.retryAfter, retryAfter, nom);
  });
}

test('D6 — Retry-After jamais posé hors 503 (aucune incitation à rejouer une erreur permanente)', () => {
  for (const [, err] of CAS) {
    const r = classer(err);
    if (r.status !== 503) assert.equal(r.retryAfter, null);
  }
});

test('D6 — aucune réponse ne contient SQL, pile ni message interne (NODE_ENV de test)', () => {
  for (const [nom, err] of CAS) {
    const brut = JSON.stringify(classer(err).body);
    assert.doesNotMatch(brut, /stack|at [\w.]+ \(|Raw query failed|SELECT |secret=abc|division by zero|deadlock detected/i, nom);
  }
});

test('D6 — une ZodError reste une erreur de validation, avec ses champs', () => {
  const err = zodErreur();
  assert.ok(err instanceof ZodError);
  const r = classer(err);
  assert.equal(r.status, 422);
  assert.ok(Array.isArray(r.body.errors) && r.body.errors.length > 0);
});
