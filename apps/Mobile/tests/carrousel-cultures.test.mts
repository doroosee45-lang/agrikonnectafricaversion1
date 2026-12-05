import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  CARTES_PAR_PAGE,
  ECART_CARTES,
  INTERVALLE_CARROUSEL_MS,
  enPages,
  largeurCarte,
  pageDuDecalage,
  pageSuivante,
} from '../src/components/public-site/home/carrousel-cultures.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const CULTURES = ['manioc', 'mais', 'riz', 'arachide', 'plantain', 'cacao', 'cafe', 'legumes'];

describe('Carrousel « Produits agricoles et productions » (accueil mobile)', () => {
  it('8 cultures → 4 pages de 2 cartes côte à côte', () => {
    assert.equal(CARTES_PAR_PAGE, 2);
    const pages = enPages(CULTURES);
    assert.equal(pages.length, 4);
    assert.ok(pages.every((p) => p.length === 2));
    assert.deepEqual(pages.flat(), CULTURES, 'ordre conservé');
    assert.deepEqual(enPages(['a', 'b', 'c']), [['a', 'b'], ['c']]);
  });

  it('défilement automatique toutes les 2 s, en boucle', () => {
    assert.equal(INTERVALLE_CARROUSEL_MS, 2000);
    assert.deepEqual([0, 1, 2, 3].map((p) => pageSuivante(p, 4)), [1, 2, 3, 0]);
    assert.equal(pageSuivante(0, 0), 0);
  });

  it('page d’après le défilement manuel ; largeur des cartes', () => {
    assert.equal(pageDuDecalage(0, 360, 4), 0);
    assert.equal(pageDuDecalage(370, 360, 4), 1);
    assert.equal(pageDuDecalage(5000, 360, 4), 3);
    assert.equal(pageDuDecalage(-20, 360, 4), 0);
    assert.equal(largeurCarte(360), (360 - ECART_CARTES) / 2);
  });

  it('composant : pause au toucher, reprise, minuterie nettoyée, points de pagination', () => {
    const code = lire('../src/components/public-site/home/CarrouselCultures.tsx');
    for (const motif of [/horizontal/, /pagingEnabled/, /onScrollBeginDrag=\{suspendre\}/, /onTouchStart=\{suspendre\}/, /onScrollEndDrag=\{reprendre\}/, /clearInterval\(minuterie\)/, /INTERVALLE_CARROUSEL_MS/, /styles\.points/]) {
      assert.match(code, motif);
    }
    assert.match(code, /numberOfLines=\{1\}/);
    assert.match(code, /router\.push\('\/farmers'/, 'même navigation qu’avant');
  });

  it('section : un seul nom par culture (plus de « Cassava / Manioc »), carrousel monté', () => {
    const section = lire('../src/components/public-site/home/WebHomeSections.tsx');
    assert.match(section, /<CarrouselCultures/);
    assert.doesNotMatch(section, /cassavaManioc/);
    assert.ok(!/\/\s/.test(section.match(/const PRODUCTS[\s\S]*?\];/)![0].replace(/\/\/.*$/gm, '')), 'aucun libellé « X / Y »');
  });
});
