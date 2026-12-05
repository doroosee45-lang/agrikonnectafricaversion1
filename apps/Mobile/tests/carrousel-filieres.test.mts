import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  CARTES_PAR_PAGE,
  ECART_PAGE,
  INTERVALLE_FILIERES_MS,
  enPages,
  largeurCarte,
  pageDuDecalage,
  pageSuivante,
} from '../src/components/public-site/home/carrousel-horizontal.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const FILIERES = ['vegetales', 'elevage', 'aquaculture', 'perennes-transformation'];

describe('Carrousel HORIZONTAL « Filières végétales et animales » (accueil mobile)', () => {
  it('4 filières → 2 pages de 2 cartes côte à côte, écart 12 px', () => {
    assert.equal(CARTES_PAR_PAGE, 2);
    assert.equal(ECART_PAGE, 12);
    const pages = enPages(FILIERES);
    assert.deepEqual(pages, [['vegetales', 'elevage'], ['aquaculture', 'perennes-transformation']]);
    assert.equal(largeurCarte(360), (360 - 12) / 2);
  });

  it('défilement automatique toutes les 4 s, en boucle', () => {
    assert.equal(INTERVALLE_FILIERES_MS, 4000);
    assert.deepEqual([0, 1].map((p) => pageSuivante(p, 2)), [1, 0]);
  });

  it('page d’après le glissement manuel', () => {
    assert.equal(pageDuDecalage(0, 360, 2), 0);
    assert.equal(pageDuDecalage(350, 360, 2), 1);
    assert.equal(pageDuDecalage(9999, 360, 2), 1);
  });

  it('composant : FlatList horizontale paginée, pause au toucher/glissement, minuterie nettoyée, points', () => {
    const generique = lire('../src/components/public-site/home/CarrouselHorizontal.tsx');
    for (const motif of [
      /horizontal/,
      /pagingEnabled/,
      /onTouchStart=\{suspendre\}/,
      /onScrollBeginDrag=\{suspendre\}/,
      /onScrollEndDrag=\{reprendre\}/,
      /clearInterval\(minuterie\)/,
      /styles\.points/,
    ]) {
      assert.match(generique, motif);
    }
    const code = lire('../src/components/public-site/home/CarrouselFilieres.tsx');
    for (const motif of [
      /<CarrouselHorizontal/,
      /parPage=\{CARTES_PAR_PAGE\}/,
      /intervalleMs=\{INTERVALLE_FILIERES_MS\}/,
      /numberOfLines=\{1\}/,
      /height: 118/,
      /router\.push\(`\/filieres\/\$\{filiere\.slug\}`/,
    ]) {
      assert.match(code, motif);
    }
  });

  it('section : carrousel monté avec les 4 filières, titre affiché une seule fois', () => {
    const section = lire('../src/components/public-site/home/WebHomeSections.tsx');
    const bloc = section.slice(section.indexOf('export function ValueChainsSection'), section.indexOf('export function CooperativesSection'));
    assert.match(bloc, /<CarrouselFilieres/);
    assert.match(bloc, /FILIERES\.map/);
    assert.doesNotMatch(bloc, /<MediaCard/);
    const carte = lire('../src/components/public-site/home/CarrouselFilieres.tsx');
    const textesVisibles = carte.match(/\{filiere\.titre\}\s*<\/Text>/g) ?? [];
    assert.equal(textesVisibles.length, 1, 'nom de la filière rendu une seule fois (hors libellé d’accessibilité)');
  });
});
