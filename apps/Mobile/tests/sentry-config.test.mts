import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/**
 * Supervision des erreurs (Sentry) — garde-fous de configuration du Mobile.
 * Le module importe le SDK natif React Native (non chargeable sous Node) :
 * ces contrôles portent sur la source et la configuration Expo/EAS.
 */
const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (chemin: string) => readFileSync(join(racine, chemin), 'utf8');

describe('Sentry Mobile — activation et confidentialité', () => {
  const source = lire('src/lib/sentry.ts');

  it('initialisation conditionnée à EXPO_PUBLIC_SENTRY_DSN (aucun envoi sans DSN)', () => {
    assert.match(source, /process\.env\.EXPO_PUBLIC_SENTRY_DSN/);
    assert.match(source, /if \(!SENTRY_DSN \|\| initialise\) return initialise;/);
  });

  it('aucune donnée personnelle par défaut, ni capture d’écran, ni hiérarchie de vues, ni Replay', () => {
    assert.match(source, /sendDefaultPii: false/);
    assert.match(source, /attachScreenshot: false/);
    assert.match(source, /attachViewHierarchy: false/);
    assert.doesNotMatch(source, /mobileReplayIntegration|replaysSessionSampleRate|replaysOnErrorSampleRate/);
  });

  it('événements nettoyés : corps retiré, en-têtes et URL sensibles masqués', () => {
    assert.match(source, /beforeSend: nettoyerEvenement/);
    assert.match(source, /beforeBreadcrumb: nettoyerFilAriane/);
    assert.match(source, /data: undefined/);
    for (const entete of ['authorization', 'cookie', 'x-mfa-proof']) assert.ok(source.includes(`'${entete}'`), entete);
  });

  it('racine enveloppée par Sentry.wrap et initialisation au chargement du layout', () => {
    const layout = lire('src/app/_layout.tsx');
    assert.match(layout, /initialiserSentry\(\);/);
    assert.match(layout, /export default Sentry\.wrap\(RootLayout\);/);
  });

  it('les erreurs interceptées par AppErrorBoundary sont signalées', () => {
    assert.match(lire('src/components/ui/AppErrorBoundary.tsx'), /signalerErreur\(error/);
  });

  it('plugin Expo déclaré ; envoi automatique des cartes de sources désactivé dans chaque profil EAS', () => {
    const app = JSON.parse(lire('app.json'));
    assert.ok(app.expo.plugins.includes('@sentry/react-native'));
    const eas = JSON.parse(lire('eas.json'));
    for (const [profil, conf] of Object.entries(eas.build) as Array<[string, { env?: Record<string, string> }]>) {
      assert.equal(conf.env?.SENTRY_DISABLE_AUTO_UPLOAD, 'true', profil);
    }
  });
});
