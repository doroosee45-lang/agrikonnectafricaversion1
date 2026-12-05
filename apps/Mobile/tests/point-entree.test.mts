import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

/**
 * Une seule application, un seul point d'entrée (local = APK = production).
 *
 * `index.js` enregistre les gestionnaires push et appels en ARRIÈRE-PLAN
 * (application fermée : notification, sonnerie) puis démarre expo-router.
 * `package.json` pointait directement sur `expo-router/entry` : `index.js`
 * n'était jamais exécuté, en local comme dans l'APK.
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('Point d’entrée unique de l’application Mobile', () => {
  it('package.json démarre sur index.js', () => {
    assert.equal(JSON.parse(lire('../package.json')).main, 'index.js');
  });

  it('index.js enregistre push puis appels en arrière-plan, et démarre expo-router en dernier', () => {
    const entree = lire('../index.js');
    const push = entree.indexOf("import './src/services/pushBackground';");
    const appels = entree.indexOf("import './src/features/calls/background';");
    const routeur = entree.indexOf("import 'expo-router/entry';");
    assert.ok(push >= 0 && appels > push && routeur > appels, 'ordre : push → appels → expo-router');
  });

  it('aucune seconde application Expo : un seul app.json / eas.json, routes dans src/app', () => {
    assert.ok(existsSync(new URL('../src/app/_layout.tsx', import.meta.url)));
    assert.equal(existsSync(new URL('../app/_layout.tsx', import.meta.url)), false, 'pas de dossier app/ parallèle');
    const eas = JSON.parse(lire('../eas.json'));
    assert.deepEqual(Object.keys(eas.build).sort(), ['development', 'preview', 'production']);
  });
});
