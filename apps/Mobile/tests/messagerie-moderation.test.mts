import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  composerMotif,
  discussionOuverte,
  libelleDiscussionFermee,
  MOTIF_MAX,
  MOTIF_MIN,
  MOTIFS_SIGNALEMENT,
  peutSignaler,
} from '../src/features/messaging/moderation.ts';

/**
 * AG-02 (audit global V1) — signalement d'un message et archivage d'une
 * discussion depuis l'application Mobile, sur les routes serveur EXISTANTES.
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('AG-02 — règles partagées', () => {
  it('motifs conformes à la validation serveur (5 à 500 caractères), code stable', () => {
    for (const { code } of MOTIFS_SIGNALEMENT.filter((m) => m.code !== 'AUTRE')) {
      const motif = composerMotif(code);
      assert.ok(motif && motif.length >= MOTIF_MIN && motif.startsWith(`[${code}] `), code);
    }
    assert.equal(composerMotif('AUTRE'), null);
    assert.equal(composerMotif('AUTRE', 'Usurpation'), '[AUTRE] Autre motif — Usurpation');
    assert.equal(composerMotif('SPAM', 'x'.repeat(2000))?.length, MOTIF_MAX);
  });

  it('signalement : seulement le message d’un autre, connu du serveur ; discussion fermée hors OPEN', () => {
    assert.equal(peutSignaler({ senderId: 'b', serverId: 'm1' }, 'a'), true);
    assert.equal(peutSignaler({ senderId: 'a', serverId: 'm1' }, 'a'), false);
    assert.equal(peutSignaler({ senderId: 'b', serverId: null }, 'a'), false);
    assert.equal(discussionOuverte('OPEN'), true);
    assert.equal(discussionOuverte('ARCHIVED'), false);
    assert.match(libelleDiscussionFermee('BLOCKED', true) ?? '', /modération/);
  });

  it('parité stricte avec le Web : même module, au commentaire d’en-tête près', () => {
    const sansEntete = (s: string) => s.replace(/copie identique : apps\/\w+\/src/, '');
    assert.equal(
      sansEntete(lire('../src/features/messaging/moderation.ts')),
      sansEntete(lire('../../web/src/features/messaging/moderation.ts')),
    );
  });
});

describe('AG-02 — câblage de l’écran de discussion', () => {
  const ecran = lire('../src/features/messaging/conversation/EcranConversation.tsx');
  const bulle = lire('../src/features/messaging/conversation/components/ElementsFil.tsx');
  const feuille = lire('../src/features/messaging/conversation/components/FeuilleSignalement.tsx');

  it('signalement par appui long sur une bulle reçue, route existante', () => {
    assert.match(bulle, /onLongPress=\{signalable \? signaler : undefined\}/);
    assert.match(bulle, /const signalable = !mien && Boolean\(serverId\)/);
    assert.match(feuille, /messagingApi\.reportMessage\(/);
    assert.match(ecran, /onSignaler=\{canWrite \? signaler : undefined\}/);
  });

  it('archivage confirmé puis route existante ; saisie remplacée par une bannière si fermée', () => {
    assert.match(ecran, /messagingApi\.archive\(conversationId\)/);
    assert.match(ecran, /style: 'destructive', onPress: \(\) => archivage\.mutate\(\)/);
    assert.match(ecran, /bandeauFermee \?/);
  });

  it('aucun blocage d’interlocuteur côté utilisateur (route réservée à la modération)', () => {
    assert.doesNotMatch(ecran + feuille, /messagingApi\.block\(/);
  });
});
