/**
 * Audit F-09 (Lot C, Phase 2 V1) — gabarits i18n : mêmes traductions, coût borné.
 *
 * Oracle : l'algorithme d'AVANT correctif, réimplémenté ici à l'identique
 * (toutes les regex ancrées essayées dans l'ordre). Le nouvel algorithme ajoute
 * un préfiltre littéral (préfixe et suffixe de chaque regex ancrée) et une borne
 * de longueur : sous la borne, les résultats doivent être STRICTEMENT identiques.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { MESSAGES_EN } from '../src/shared/i18n/messages.en.js';
import { LONGUEUR_MAX_GABARIT, translateMessage } from '../src/shared/i18n/index.js';

// ─── oracle : algorithme antérieur (copie fidèle) ─────────────────────────────
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exact = new Map();
const patterns = [];
for (const [fr, en, params = []] of MESSAGES_EN) {
  if (!params.length) { exact.set(fr, en); continue; }
  const names = [];
  let source = '';
  let rest = fr;
  const re = new RegExp(`\\{(${params.map(escapeRegex).join('|')})\\}`);
  for (let m = rest.match(re); m; m = rest.match(re)) {
    source += escapeRegex(rest.slice(0, m.index)) + '([\\s\\S]*?)';
    names.push(m[1]);
    rest = rest.slice(m.index + m[0].length);
  }
  source += escapeRegex(rest);
  patterns.push({ regex: new RegExp(`^${source}$`), names, en, fr, params });
  exact.set(fr, en);
}
const oracle = (message) => {
  if (typeof message !== 'string' || !message) return message;
  const e = exact.get(message);
  if (e !== undefined) return e;
  for (const { regex, names, en } of patterns) {
    const m = message.match(regex);
    if (!m) continue;
    const values = Object.fromEntries(names.map((name, i) => [name, m[i + 1]]));
    return en.replace(/\{(\w+)\}/g, (all, name) => {
      if (!(name in values)) return all;
      const value = values[name];
      return exact.get(value) ?? value;
    });
  }
  return message;
};

// ─── jeu de messages ─────────────────────────────────────────────────────────
const VALEURS = [
  'Maïs', '42', '', ' ', 'pH du sol', 'Ferme Kivu — lot 12', '{nom}', '}{', '$&', '\\', '(.*)',
  'ligne 1\nligne 2', '🌱 récolte', 'x'.repeat(150),
  // valeurs qui sont elles-mêmes des messages du catalogue (traduction imbriquée)
  ...MESSAGES_EN.filter(([, , p]) => !p?.length).slice(0, 15).map(([fr]) => fr),
];
const remplir = (fr, params, valeur, i) =>
  params.reduce((s, p, k) => s.split(`{${p}}`).join(k % 2 ? valeur : VALEURS[(i + k) % VALEURS.length]), fr);

const messages = [];
for (const [fr] of MESSAGES_EN) messages.push(fr);
for (const [i, { fr, params }] of patterns.entries()) {
  for (const valeur of VALEURS) {
    const m = remplir(fr, params, valeur, i);
    messages.push(m, `${m}.`, ` ${m}`, m.slice(0, -1));
    // séparateurs du gabarit répétés dans les valeurs (piège à retours arrière)
    const seps = fr.split(/\{\w+\}/);
    messages.push(seps.map((s) => s + (s || ' ').repeat(5)).join(valeur));
  }
}
messages.push('Message libre sans gabarit', 'Erreur inconnue', 'a'.repeat(999), 'é'.repeat(LONGUEUR_MAX_GABARIT));

test('F-09 — équivalence stricte avec l’algorithme antérieur sous la borne de longueur', () => {
  let compares = 0;
  for (const message of messages) {
    if (message.length > LONGUEUR_MAX_GABARIT) continue;
    assert.equal(translateMessage(message, 'en'), oracle(message), JSON.stringify(message).slice(0, 200));
    compares += 1;
  }
  assert.ok(compares > 5000, `jeu trop petit : ${compares}`);
});

test('F-09 — tout le catalogue : chaque message français (gabarit compris) est traduit comme avant', () => {
  for (const [fr] of MESSAGES_EN) {
    assert.equal(translateMessage(fr, 'en'), oracle(fr), fr);
  }
});

test('F-09 — chaque gabarit rempli est bien traduit (le préfiltre ne perd aucune correspondance)', () => {
  for (const [i, { fr, params, en }] of patterns.entries()) {
    const message = remplir(fr, params, 'VALEUR', i);
    if (message.length > LONGUEUR_MAX_GABARIT || exact.has(message)) continue;
    const attendu = oracle(message);
    assert.equal(translateMessage(message, 'en'), attendu, fr);
    // L'oracle a reconnu un gabarit (premier gagnant) : la sortie diffère du français.
    if (attendu === message) assert.fail(`gabarit non reconnu par l’oracle : ${fr} → ${en}`);
  }
});

test('F-09 — au-delà de la borne : rendu tel quel, sans essayer les gabarits', () => {
  const [{ fr, params }] = patterns;
  const long = params.reduce((s, p) => s.split(`{${p}}`).join('x'.repeat(LONGUEUR_MAX_GABARIT)), fr);
  assert.ok(long.length > LONGUEUR_MAX_GABARIT);
  assert.equal(translateMessage(long, 'en'), long);
  // Un message EXACT du catalogue reste traduit quelle que soit la borne (aucun n'est si long).
  assert.ok(Math.max(...MESSAGES_EN.map(([f]) => f.length)) < LONGUEUR_MAX_GABARIT);
});

test('F-09 — français : aucun changement (aucune traduction tentée)', () => {
  for (const message of messages.slice(0, 500)) assert.equal(translateMessage(message, 'fr'), message);
});

test('F-09 — coût borné sur une entrée hostile de longueur maximale', () => {
  // Pour chaque gabarit : préfixe correct, séparateurs répétés jusqu'à la borne, fin incorrecte.
  let pire = 0;
  for (const { fr } of patterns) {
    const seps = fr.split(/\{\w+\}/);
    let s = seps[0];
    for (let k = 1; k < seps.length; k += 1) s += (seps[k] || ' ').repeat(400) + seps[k];
    s = `${s.slice(0, LONGUEUR_MAX_GABARIT - 1)}#`;
    const debut = performance.now();
    translateMessage(s, 'en');
    pire = Math.max(pire, performance.now() - debut);
  }
  // Budget large (machines d'intégration lentes) : l'ordre de grandeur mesuré est la milliseconde.
  assert.ok(pire < 100, `pire cas : ${pire.toFixed(2)} ms`);
});
