import test from 'node:test';
import assert from 'node:assert/strict';

import { urlExecutionPrisma, verifierUrlBase } from '../src/config/databaseUrl.js';

const HOTE = 'aws-0-eu-west-1.pooler.supabase.com';

test('pooler Supabase en mode session (5432) : avertissement EMAXCONNSESSION', () => {
  const { avertissements } = verifierUrlBase({ DATABASE_URL: `postgresql://u:p@${HOTE}:5432/postgres?schema=public` });
  assert.ok(avertissements.some((a) => a.includes('mode session')));
  assert.ok(avertissements.some((a) => a.includes('connection_limit')));
});

test('mode transaction complet (6543 + pgbouncer + connection_limit) : aucun avertissement', () => {
  const { avertissements } = verifierUrlBase({
    DATABASE_URL: `postgresql://u:p@${HOTE}:6543/postgres?pgbouncer=true&connection_limit=5&schema=public`,
  });
  assert.deepEqual(avertissements, []);
});

test('mode transaction sans pgbouncer=true : avertissement', () => {
  const { avertissements } = verifierUrlBase({ DATABASE_URL: `postgresql://u:p@${HOTE}:6543/postgres?connection_limit=5` });
  assert.ok(avertissements.some((a) => a.includes('pgbouncer=true')));
});

test('base locale (hors pooler Supabase) : aucun avertissement', () => {
  assert.deepEqual(verifierUrlBase({ DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/app' }).avertissements, []);
});

test("l'avertissement ne contient jamais l'adresse ni le mot de passe", () => {
  const { avertissements } = verifierUrlBase({ DATABASE_URL: `postgresql://u:SECRETXYZ@${HOTE}:5432/postgres` });
  for (const a of avertissements) {
    assert.equal(a.includes('SECRETXYZ'), false);
    assert.equal(a.includes(HOTE), false);
  }
});

test('exécution : mode session (5432) corrigé en mode transaction complet', () => {
  const { url, corrections } = urlExecutionPrisma(`postgresql://postgres.ref:secret@${HOTE}:5432/postgres?schema=public`);
  const u = new URL(url);
  assert.equal(u.port, '6543');
  assert.equal(u.searchParams.get('pgbouncer'), 'true');
  assert.equal(u.searchParams.get('connection_limit'), '5');
  assert.equal(u.searchParams.get('schema'), 'public', 'paramètres existants conservés');
  assert.equal(u.username, 'postgres.ref');
  assert.equal(u.password, 'secret');
  assert.equal(corrections.length, 3);
  assert.ok(corrections.every((c) => !c.includes('secret') && !c.includes(HOTE)), 'jamais l’adresse ni le mot de passe');
});

test('exécution : 6543 sans pgbouncer → ajouté ; connection_limit existant conservé', () => {
  const { url, corrections } = urlExecutionPrisma(`postgresql://u:p@${HOTE}:6543/postgres?connection_limit=3`);
  const u = new URL(url);
  assert.equal(u.searchParams.get('pgbouncer'), 'true');
  assert.equal(u.searchParams.get('connection_limit'), '3');
  assert.deepEqual(corrections, ['pgbouncer=true ajouté']);
});

test('exécution : URL déjà conforme, base locale ou URL invalide → inchangée (null)', () => {
  assert.deepEqual(urlExecutionPrisma(`postgresql://u:p@${HOTE}:6543/postgres?pgbouncer=true&connection_limit=5`), { url: null, corrections: [] });
  assert.deepEqual(urlExecutionPrisma('postgresql://u:p@127.0.0.1:5432/app'), { url: null, corrections: [] });
  assert.deepEqual(urlExecutionPrisma(undefined), { url: null, corrections: [] });
  assert.deepEqual(urlExecutionPrisma('pas une url'), { url: null, corrections: [] });
});
