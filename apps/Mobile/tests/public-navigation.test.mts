import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getNavbarLayout } from '../src/components/public-site/navbar-layout.ts';
import { ONGLETS_PUBLICS, afficherRetourPublic } from '../src/components/public-site/navigationBasse.ts';
import { LAYOUT, SPACING } from '../src/theme/space.ts';

const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('navigation publique', () => {
  it('barre du haut : pages secondaires seulement, sans doublon de la barre basse', () => {
    const navbar = lire('../src/components/public-site/Navbar.tsx');
    const destinations = [...navbar.matchAll(/href:\s*'(\/[^']+)'/g)].map((match) => match[1]);
    for (const route of ['/accueil', '/a-propos', '/services', '/farmers']) {
      assert.ok(destinations.includes(route), `${route} est absente de la navigation`);
    }
    // Actualités et Contact ont leur onglet dans la barre basse : plus dans la barre du haut.
    for (const route of ['/actualites', '/contact']) {
      assert.ok(!destinations.includes(route), `${route} est en doublon avec la barre basse`);
      assert.ok(ONGLETS_PUBLICS.some((o) => o.route === route), `${route} reste accessible en bas`);
    }
    // Écrans V2-V5 retirés en V1 : la barre ne doit plus y mener (page introuvable).
    // `/projets` (V4) : l'écran appelle GET /projects, absent du Core API V1 (404
    // « Route introuvable », vérifié sur le Core API réel) — stabilisation V1.
    for (const route of ['/marches', '/public-site/data', '/tenders', '/prices', '/projets']) {
      assert.ok(!destinations.includes(route), `${route} mène à un écran retiré`);
    }
  });

  it('barre du haut : retour ←, logo, puis Connexion (public) ou notifications et profil (connecté)', () => {
    const navbar = lire('../src/components/public-site/Navbar.tsx');
    assert.match(navbar, /icon="arrow-back"/);
    assert.match(navbar, /<Logo size=\{32\} showTagline \/>/);
    assert.match(navbar, /router\.push\('\/auth\/login'\)/);
    assert.doesNotMatch(navbar, /nav\.signup|\/auth\/register/, 'pas de lien « Créer un compte » dans la barre du haut');
    assert.match(navbar, /icon="notifications-outline"/);
    assert.match(navbar, /getUserProfileRoute/);
    assert.match(navbar, /COULEUR_ACTIVE/);
  });

  it('bouton retour sur les pages secondaires uniquement', () => {
    for (const racine of ['/', '/accueil', '/farmers', '/actualites', '/tracer-un-lot', '/contact']) {
      assert.equal(afficherRetourPublic(racine), false, racine);
    }
    for (const secondaire of ['/a-propos', '/services', '/faq', '/actualites/12', '/producteurs/ferme-x']) {
      assert.equal(afficherRetourPublic(secondaire), true, secondaire);
    }
  });

  it('barre d’application pleine largeur sous la barre d’état ; le contenu commence dessous', () => {
    for (const width of [320, 390, 768, 1024, 1280, 1920]) {
      const insets = { top: 24, bottom: 20, left: 0, right: 0 };
      const layout = getNavbarLayout(width, 800, insets, LAYOUT, SPACING.sm);
      assert.equal(layout.barLeft, 0);
      assert.equal(layout.barWidth, width);
      assert.equal(layout.barTop, 0);
      assert.equal(layout.barHeight, 24 + LAYOUT.navbarHeight);
      assert.equal(layout.contentTop, layout.barHeight);
      assert.equal(layout.contentTop + layout.panelMaxHeight + insets.bottom + 8, 800);
    }
  });

  it('respecte les zones de sécurité latérales (paysage) et les écrans courts', () => {
    const layout = getNavbarLayout(844, 390, { top: 0, bottom: 21, left: 47, right: 0 }, LAYOUT, SPACING.sm);
    assert.ok(layout.paddingLeft >= 47);
    assert.ok(layout.contentTop + layout.panelMaxHeight <= 390 - 21);
  });
});

describe('en-têtes connectés harmonisés avec les barres publiques', () => {
  for (const chemin of ['../src/components/app/AppHeader.tsx', '../src/components/farmer/FarmerHeader.tsx']) {
    it(chemin.split('/').pop()!, () => {
      const code = lire(chemin);
      assert.match(code, /edges=\{\['top'\]\}/, 'SafeArea haute');
      assert.match(code, /borderBottomColor: COLORS\.lightBorder/);
      assert.match(code, /COULEUR_ACTIVE/);
      const boutons = code.split('<IconButton').length - 1;
      assert.ok(boutons > 0);
      assert.equal(code.split('bordered={false}').length - 1, boutons, 'boutons d’icône sans contour, vert forêt');
    });
  }
});
