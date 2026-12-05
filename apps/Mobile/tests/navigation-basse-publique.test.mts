import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ONGLETS_PUBLICS, ongletActif } from '../src/components/public-site/navigationBasse.ts';
import { COULEUR_ACTIVE, COULEUR_INDICATEUR, HAUTEUR_BARRE_BASSE, margeBasseContenu } from '../src/components/navigation/barreBasse.ts';
import { barrePubliqueAffichee, signalerBarrePublique } from '../src/components/public-site/barrePubliqueActive.ts';
import { EXEMPLE_CODE_LOT, estCodeLot, normaliserCodeLot } from '../src/lib/codeLot.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('Barre de navigation basse des écrans publics', () => {
  it('cinq onglets dans l’ordre demandé, chacun vers une route existante', () => {
    assert.deepEqual(ONGLETS_PUBLICS.map((o) => o.libelle.fr), ['Accueil', 'Exploitations', 'Actualités', 'Tracer un lot', 'Contact']);
    for (const o of ONGLETS_PUBLICS) {
      const fichier = new URL(`../src/app${o.route}.tsx`, import.meta.url);
      assert.doesNotThrow(() => readFileSync(fichier), `route ${o.route}`);
    }
  });

  it('couleurs de l’onglet actif : vert forêt #1B4332 et or #D6A64F', () => {
    assert.equal(COULEUR_ACTIVE, '#1B4332');
    assert.equal(COULEUR_INDICATEUR, '#D6A64F');
  });

  it('onglet actif selon le chemin (préfixe le plus long)', () => {
    assert.equal(ongletActif('/'), 'accueil');
    assert.equal(ongletActif('/accueil'), 'accueil');
    assert.equal(ongletActif('/farmers'), 'exploitations');
    assert.equal(ongletActif('/public-site/farm/abc'), 'exploitations');
    assert.equal(ongletActif('/producteurs/ferme-x'), 'exploitations');
    assert.equal(ongletActif('/actualites/12'), 'actualites');
    assert.equal(ongletActif('/tracer-un-lot'), 'tracer');
    assert.equal(ongletActif('/contact'), 'contact');
    assert.equal(ongletActif('/public-site/a-propos'), null);
    assert.equal(ongletActif('/faq'), null);
    assert.equal(ongletActif('/accueillir'), null, 'pas de faux préfixe');
  });

  it('marge basse : hauteur de barre + zone de sécurité de l’appareil', () => {
    assert.equal(margeBasseContenu(0), HAUTEUR_BARRE_BASSE);
    assert.equal(margeBasseContenu(24), HAUTEUR_BARRE_BASSE + 24);
  });

  it('PublicShell monte la barre basse sous le défilement et garde la Navbar du haut', () => {
    const shell = lire('../src/components/public-site/PublicShell.tsx');
    assert.match(shell, /<BottomNavigation \/>/);
    assert.match(shell, /<Navbar items=\{items\} \/>/);
    assert.ok(shell.indexOf('</Animated.ScrollView>') < shell.indexOf('<BottomNavigation />'), 'barre hors du défilement');
    assert.match(lire('../src/components/public-site/BottomNavigation.tsx'), /<BarreOngletsBasse/);
    const commun = lire('../src/components/navigation/BarreOngletsBasse.tsx');
    assert.match(commun, /useSafeAreaInsets/);
    assert.match(commun, /margeSecuriteBarre\(insets\.bottom\)/);
  });

  it('pas de double barre : la barre de l’espace connecté s’efface sur les pages publiques', () => {
    assert.equal(barrePubliqueAffichee(), false);
    const retirer = signalerBarrePublique();
    assert.equal(barrePubliqueAffichee(), true);
    retirer();
    retirer();
    assert.equal(barrePubliqueAffichee(), false, 'désinscription idempotente');
    const nav = lire('../src/components/app/RolePersistentNav.tsx');
    assert.match(nav, /useBarrePubliqueAffichee\(\)/);
    assert.match(nav, /if \(barrePublique\) return null;/);
  });
});

describe('Écran « Tracer un lot »', () => {
  it('valide la forme d’un code de lot', () => {
    assert.equal(estCodeLot(EXEMPLE_CODE_LOT), true);
    assert.equal(normaliserCodeLot(' lot-cd-2026-7k3m 9q2x '), 'LOT-CD-2026-7K3M9Q2X');
    assert.equal(estCodeLot('PLT-CD-2026-7K3M9Q2X'), false, 'code de parcelle refusé');
    assert.equal(estCodeLot('LOT-'), false);
    assert.equal(estCodeLot(''), false);
  });

  it('aucun appel réseau ni donnée inventée : état de disponibilité affiché', () => {
    const ecran = lire('../src/app/tracer-un-lot.tsx');
    assert.doesNotMatch(ecran, /publicApi|services\/api|fetch\(|useQuery|['"`]\/(public\/)?lots/);
    assert.match(ecran, /tracer-lot-disponibilite/);
    assert.match(ecran, /<PublicShell active="tracer-un-lot">/);
  });
});
