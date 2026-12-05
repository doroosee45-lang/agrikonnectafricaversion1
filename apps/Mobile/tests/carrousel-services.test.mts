import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  INTERVALLE_SERVICES_MS,
  enPages,
  largeurCarte,
  pageSuivante,
} from '../src/components/public-site/home/carrousel-horizontal.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const SERVICES = ['traceability', 'market', 'investment', 'insights', 'cooperative', 'ai'];

describe('Carrousel HORIZONTAL « Services » (accueil mobile)', () => {
  it('une carte pleine largeur par vue : 6 services → 6 pages', () => {
    assert.equal(enPages(SERVICES, 1).length, 6);
    assert.equal(largeurCarte(360, 1), 360);
  });

  it('défilement automatique toutes les 5 s, retour au début après le dernier service', () => {
    assert.equal(INTERVALLE_SERVICES_MS, 5000);
    assert.equal(pageSuivante(5, 6), 0);
    assert.equal(pageSuivante(2, 6), 3);
  });

  it('même mécanique et même carte que les Opportunités, avec l’icône du service', () => {
    const code = lire('../src/components/public-site/home/CarrouselServices.tsx');
    for (const motif of [
      /<CarrouselHorizontal/,
      /parPage=\{1\}/,
      /intervalleMs=\{INTERVALLE_SERVICES_MS\}/,
      /<CartePleineLargeur/,
      /icone=\{service\.icone\}/,
    ]) {
      assert.match(code, motif);
    }
    assert.match(lire('../src/components/public-site/home/CarrouselOpportunites.tsx'), /<CartePleineLargeur/);
    assert.match(lire('../src/components/public-site/home/CartePleineLargeur.tsx'), /<Ionicons name=\{icone\}/);
  });

  it('même action au clic : /services ; section montée avec les six services', () => {
    assert.match(lire('../src/components/public-site/home/CarrouselServices.tsx'), /router\.push\('\/services' as never\)/);
    const section = lire('../src/components/public-site/home/WebHomeSections.tsx');
    const bloc = section.slice(section.indexOf('export function HomeServicesSection'), section.indexOf('export function TraceabilityCtaSection'));
    assert.match(bloc, /<CarrouselServices/);
    assert.match(bloc, /PLATFORM_FEATURES\.map/);
    assert.match(bloc, /libelleBouton=\{t\('ui\.ouvrir'\)\}/);
    assert.doesNotMatch(bloc, /<CartePhoto/);
  });
});
