/**
 * D13-F2 (arbitrage du 2026-12-02) — SETTINGS_SECRET_KEY obligatoire en production,
 * plus aucun repli sur la clé de service Supabase en production.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { verifierCleParametres, materiauCleParametres } from '../src/config/settingsKey.js';

test('F2 : en production, l’absence de SETTINGS_SECRET_KEY bloque le démarrage', () => {
  assert.equal(verifierCleParametres({ NODE_ENV: 'production' }).erreurs.length, 1);
  assert.equal(verifierCleParametres({ NODE_ENV: 'production', SETTINGS_SECRET_KEY: '   ' }).erreurs.length, 1);
  assert.equal(verifierCleParametres({ NODE_ENV: 'production', SETTINGS_SECRET_KEY: 'k'.repeat(32) }).erreurs.length, 0);
});

test('F2 : hors production, l’absence de clé n’empêche pas de démarrer', () => {
  assert.equal(verifierCleParametres({ NODE_ENV: 'development' }).erreurs.length, 0);
  assert.equal(verifierCleParametres({ NODE_ENV: 'test' }).erreurs.length, 0);
});

test('F2 : aucun repli sur la clé de service en production', () => {
  assert.equal(materiauCleParametres({ NODE_ENV: 'production', SUPABASE_SERVICE_ROLE_KEY: 'service' }), null);
  assert.equal(materiauCleParametres({ NODE_ENV: 'production', SETTINGS_SECRET_KEY: 'dediee', SUPABASE_SERVICE_ROLE_KEY: 'service' }), 'dediee');
  assert.equal(materiauCleParametres({ NODE_ENV: 'development', SUPABASE_SERVICE_ROLE_KEY: 'service' }), 'service');
});

test('F2 : le message d’erreur cite la variable, jamais une valeur', () => {
  const [message] = verifierCleParametres({ NODE_ENV: 'production', SETTINGS_SECRET_KEY: '' }).erreurs;
  assert.match(message, /SETTINGS_SECRET_KEY/);
});
