import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  COULEUR_ACTIVE,
  COULEUR_INDICATEUR,
  HAUTEUR_BARRE_BASSE,
  iconePleine,
  margeBasseContenu,
  barreEspaceMasquee,
  margeSecuriteBarre,
  texteBadge,
} from '../src/components/navigation/barreBasse.ts';

/**
 * Une seule apparence pour toutes les barres de navigation basses Mobile :
 * site public, espaces connectés (coopérative, administration, génériques),
 * liste de messagerie et espace producteur — rendu `BarreOngletsBasse`.
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

const BARRES = {
  publique: '../src/components/public-site/BottomNavigation.tsx',
  espaces: '../src/components/app/RolePersistentNav.tsx',
  producteur: '../src/components/farmer/FarmerTabBar.tsx',
};

describe('Barres basses harmonisées', () => {
  it('jetons communs : vert forêt #1B4332, or #D6A64F, hauteur 64, SafeArea ≥ 6', () => {
    assert.equal(COULEUR_ACTIVE, '#1B4332');
    assert.equal(COULEUR_INDICATEUR, '#D6A64F');
    assert.equal(HAUTEUR_BARRE_BASSE, 64);
    assert.equal(margeSecuriteBarre(0), 6);
    assert.equal(margeSecuriteBarre(34), 34);
    assert.equal(margeBasseContenu(34), 98);
  });

  it('pastille de non-lus et icône pleine de l’onglet actif', () => {
    assert.equal(texteBadge(0), null);
    assert.equal(texteBadge(undefined), null);
    assert.equal(texteBadge(7), '7');
    assert.equal(texteBadge(120), '99+');
    assert.equal(iconePleine('home-outline'), 'home');
    assert.equal(iconePleine('grid'), 'grid');
  });

  for (const [nom, chemin] of Object.entries(BARRES)) {
    it(`barre ${nom} : rendu commun BarreOngletsBasse, aucun style propre`, () => {
      const code = lire(chemin);
      assert.match(code, /<BarreOngletsBasse/);
      assert.doesNotMatch(code, /StyleSheet\.create|COLORS\.forestGreen|withSpring/);
    });
  }

  it('rendu commun : dans le flux (jamais absolu), SafeArea, onglet actif vert/or, masqué clavier ouvert', () => {
    const commun = lire('../src/components/navigation/BarreOngletsBasse.tsx');
    assert.match(commun, /margeSecuriteBarre\(insets\.bottom\)/);
    assert.match(commun, /COULEUR_ACTIVE/);
    assert.match(commun, /COULEUR_INDICATEUR/);
    assert.match(commun, /useKeyboardState\(\(etat\) => etat\.isVisible\)/);
    const barre = commun.slice(commun.indexOf('barre: {'), commun.indexOf('rangee:'));
    assert.doesNotMatch(barre, /position: 'absolute'/, 'la barre ne recouvre pas le contenu');
  });

  it('barres dans le flux de mise en page : sous la pile (racine) et via tabBar (producteur)', () => {
    const racine = lire('../src/app/_layout.tsx');
    assert.ok(racine.indexOf('</Stack>') < racine.indexOf('<RolePersistentNav />'));
    assert.match(lire('../src/app/farmer/(tabs)/_layout.tsx'), /tabBar=\{\(props\) => <FarmerTabBar/);
  });

  it('messagerie : barre sur la liste /messages, masquée dans un fil ouvert', () => {
    const nav = lire(BARRES.espaces);
    assert.match(nav, /if \(barreEspaceMasquee\(pathname\)\) return null;/);
    assert.match(nav, /route: '\/messages', actif: pathname\.startsWith\('\/messages'\)/);
    assert.equal(barreEspaceMasquee('/messages'), false, 'liste des conversations : barre visible');
    assert.equal(barreEspaceMasquee('/messages/abc'), true, 'fil ouvert : barre masquée');
  });
});
