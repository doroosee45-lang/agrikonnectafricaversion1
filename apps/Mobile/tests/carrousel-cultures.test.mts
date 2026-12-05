import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  CARTES_PAR_RANGEE,
  DUREE_TRANSITION_MS,
  ECART_CARTES,
  INTERVALLE_CARROUSEL_MS,
  decalageVertical,
  enRangees,
  positionApresAnimation,
  positionSuivante,
  rangeeAffichee,
  rangeesAvecBoucle,
} from '../src/components/public-site/home/carrousel-cultures.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const CULTURES = ['manioc', 'mais', 'riz', 'arachide', 'plantain', 'cacao', 'cafe', 'legumes'];

describe('Carrousel VERTICAL « Produits agricoles et productions » (accueil mobile)', () => {
  it('8 cultures → 4 rangées de 2 cartes côte à côte, écart 10 px', () => {
    assert.equal(CARTES_PAR_RANGEE, 2);
    assert.equal(ECART_CARTES, 10);
    const rangees = enRangees(CULTURES);
    assert.equal(rangees.length, 4);
    assert.ok(rangees.every((r) => r.length === 2));
    assert.deepEqual(rangees.flat(), CULTURES, 'ordre conservé');
  });

  it('toutes les 2 s, la rangée suivante monte ; boucle fluide via la copie de la 1re rangée', () => {
    assert.equal(INTERVALLE_CARROUSEL_MS, 2000);
    assert.ok(DUREE_TRANSITION_MS < INTERVALLE_CARROUSEL_MS);
    const colonne = rangeesAvecBoucle(enRangees(CULTURES));
    assert.equal(colonne.length, 5);
    assert.deepEqual(colonne[4], colonne[0]);
    // 0 → 1 → 2 → 3 → 4 (copie, affichée comme la 1re) → retour instantané à 0.
    const suite = [0];
    for (let i = 0; i < 4; i += 1) suite.push(positionSuivante(suite[suite.length - 1], 4));
    assert.deepEqual(suite, [0, 1, 2, 3, 4]);
    assert.equal(rangeeAffichee(4, 4), 0);
    assert.equal(positionApresAnimation(4, 4), 0);
    assert.equal(positionApresAnimation(2, 4), 2);
    assert.equal(positionSuivante(0, 1), 0, 'une seule rangée : pas de défilement');
  });

  it('montée verticale : translateY négatif, une hauteur de rangée par étape', () => {
    assert.equal(decalageVertical(0, 180), 0);
    assert.equal(decalageVertical(3, 180), -540);
  });

  it('composant : vertical (translateY), fenêtre d’une rangée, pause au toucher, minuterie nettoyée, points', () => {
    const code = lire('../src/components/public-site/home/CarrouselCultures.tsx');
    for (const motif of [
      /translateY: translation/,
      /Animated\.timing/,
      /overflow: 'hidden'/,
      /height: hauteur/,
      /flexDirection: 'row', gap: ECART_CARTES/,
      /onTouchStart=\{suspendre\}/,
      /onTouchEnd=\{reprendre\}/,
      /clearInterval\(minuterie\)/,
      /INTERVALLE_CARROUSEL_MS/,
      /styles\.points/,
      /numberOfLines=\{1\}/,
      /router\.push\('\/farmers'/,
    ]) {
      assert.match(code, motif);
    }
    assert.doesNotMatch(code, /horizontal|FlatList|pagingEnabled/, 'plus de carrousel horizontal');
  });

  it('section : un seul nom par culture (plus de « Cassava / Manioc »), carrousel monté', () => {
    const section = lire('../src/components/public-site/home/WebHomeSections.tsx');
    assert.match(section, /<CarrouselCultures/);
    assert.doesNotMatch(section, /cassavaManioc/);
    assert.ok(!/\/\s/.test(section.match(/const PRODUCTS[\s\S]*?\];/)![0].replace(/\/\/.*$/gm, '')), 'aucun libellé « X / Y »');
  });
});
