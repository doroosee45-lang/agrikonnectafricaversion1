import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DELAI_RELECTURE_CONFIG_MS, doitRelireConfig } from '../src/features/calls/configAppels.ts';

/**
 * AG-03 (audit global V1) — cohérence Mobile / serveur des appels audio.
 *  1. une erreur de transport sur `GET /calls/config` est relue (plus d'appels
 *     « éteints » pour toute la session alors que le serveur les a activés) ;
 *  2. sans appels disponibles (serveur ou build), aucun bouton d'appel n'est
 *     affiché — parité avec le Web (CallButton renvoie null).
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('AG-03 — relecture de la configuration', () => {
  it('transport et 5xx : relire ; réponse 4xx : elle fait foi', () => {
    assert.equal(doitRelireConfig({ status: 0 }), true);
    assert.equal(doitRelireConfig(new Error('réseau')), true);
    assert.equal(doitRelireConfig({ status: 502 }), true);
    assert.equal(doitRelireConfig({ status: 403 }), false);
    assert.equal(doitRelireConfig({ status: 401 }), false);
    assert.equal(DELAI_RELECTURE_CONFIG_MS, 30_000);
  });

  it('module identique au Web', () => {
    assert.equal(lire('../src/features/calls/configAppels.ts'), lire('../../web/src/features/calls/configAppels.ts'));
  });

  it('useCalls : relecture programmée, annulée à l’arrêt', () => {
    const src = lire('../src/features/calls/useCalls.ts');
    assert.match(src, /if \(doitRelireConfig\(erreur\)\)/);
    assert.match(src, /relecture = setTimeout\(/);
    assert.match(src, /if \(relecture\) clearTimeout\(relecture\);/);
  });
});

describe('AG-03 — boutons d’appel', () => {
  it('en-tête : appel vocal et vidéo seulement si les appels sont disponibles', () => {
    const entete = lire('../src/features/messaging/conversation/components/EnTeteConversation.tsx');
    assert.match(entete, /\{appelDisponible \? \(\s*<>\s*<Pressable\s+onPress=\{onAppelVocal\}/);
    const ecran = lire('../src/features/messaging/conversation/EcranConversation.tsx');
    assert.match(ecran, /appelDisponible=\{appel\.disponible\}/);
    assert.match(ecran, /onRappeler=\{!appel\.disponible \|\|/);
  });
});
