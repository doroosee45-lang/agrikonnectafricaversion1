import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  INTERVALLE_OPPORTUNITES_MS,
  enPages,
  largeurCarte,
  pageDuDecalage,
  pageSuivante,
} from '../src/components/public-site/home/carrousel-horizontal.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const PROFILS = ['producteurs', 'acheteurs', 'transporteurs'];

describe('Carrousel HORIZONTAL « Opportunités de marché » (accueil mobile)', () => {
  it('une carte pleine largeur par vue : 3 opportunités → 3 pages', () => {
    assert.deepEqual(enPages(PROFILS, 1), [['producteurs'], ['acheteurs'], ['transporteurs']]);
    assert.equal(largeurCarte(360, 1), 360, 'pleine largeur, sans écart');
  });

  it('défilement automatique toutes les 5 s, retour au début après la dernière', () => {
    assert.equal(INTERVALLE_OPPORTUNITES_MS, 5000);
    assert.deepEqual([0, 1, 2].map((p) => pageSuivante(p, 3)), [1, 2, 0]);
    assert.equal(pageDuDecalage(720, 360, 3), 2);
  });

  it('composant : carrousel générique à 1 carte, 5 s, charte vert forêt / or', () => {
    const code = lire('../src/components/public-site/home/CarrouselOpportunites.tsx');
    for (const motif of [
      /<CarrouselHorizontal/,
      /parPage=\{1\}/,
      /intervalleMs=\{INTERVALLE_OPPORTUNITES_MS\}/,
      /<CartePleineLargeur/,
    ]) {
      assert.match(code, motif);
    }
    const carte = lire('../src/components/public-site/home/CartePleineLargeur.tsx');
    for (const motif of [/COULEUR_ACTIVE/, /COULEUR_INDICATEUR/, /numberOfLines=\{3\}/, /RADIUS\.lg/]) {
      assert.match(carte, motif);
    }
  });

  it('même action au clic : /opportunites?profil=<profil>', () => {
    const code = lire('../src/components/public-site/home/CarrouselOpportunites.tsx');
    assert.match(code, /router\.push\(`\/opportunites\?profil=\$\{opportunite\.profil\}`/);
    const section = lire('../src/components/public-site/home/WebHomeSections.tsx');
    const bloc = section.slice(section.indexOf('export function MarketSection'));
    assert.match(bloc, /<CarrouselOpportunites/);
    assert.match(bloc, /MARKET_OPPORTUNITIES\.map/);
    assert.match(bloc, /libelleBouton=\{t\('ui\.commencer'\)\}/);
    assert.doesNotMatch(bloc.slice(0, bloc.indexOf('</Section>')), /<MediaCard/);
  });
});
