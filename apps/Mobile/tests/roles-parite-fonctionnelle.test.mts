import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { PERMISSIONS, can } from '../../../backend/src/shared/permissions.js';
import * as web from '../../web/src/lib/redirects.ts';
import {
  aProfilProfessionnel,
  ESPACE_MEMBRE,
  getActiveOrganizationId,
  getEspaceRoute,
  getUserInitialRoute,
  getUserProfileRoute,
  setActiveOrganizationId,
} from '../src/lib/redirects.ts';
import { carteEtat, ESPACES_MOBILE, espaceDeRoute, menuPour } from '../src/lib/space-nav.ts';
import { placerMarqueurs, raccourciAutorise, serieMensuelle, valeurTuile } from '../src/lib/tableau-de-bord.ts';

/**
 * PARITÉ FONCTIONNELLE PAR RÔLE (suite de l'audit) — chaque rôle est vérifié
 * individuellement, avec les permissions RÉELLES du Backend, sur :
 * espace ≠ profil, raccourcis du tableau de bord réellement ouvrables (même
 * permission que la route serveur), carte d'état, profil professionnel,
 * organisation active ; et les calculs partagés (tuiles, séries, carte).
 * Logique et sources — le rendu sur appareil reste à vérifier.
 */
const racine = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const lire = (chemin: string) => readFileSync(resolve(racine, chemin), 'utf8');

const ROLES = [
  'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'FARMER', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'AGRONOMIST', 'INVESTOR', 'LAB_PARTNER', 'API_CLIENT',
  'PUBLIC_USER', 'VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN',
  'LIBRARIAN', 'ACADEMIA_ADMIN',
];
const permissionsDe = (role: string) => Object.keys(PERMISSIONS).filter((p) => can([role], p));
const utilisateur = (role: string) => ({
  status: 'ACTIVE', email: 'x@example.org', emailVerified: true, firstName: 'A', lastName: 'B',
  organizations: [{ id: 'o1', roles: [role] }],
});

/** Permission exigée par le SERVEUR pour la liste visée par chaque raccourci. */
const permissionServeur = (fichier: string, motif: RegExp) => {
  const m = lire(fichier).match(motif);
  assert.ok(m, `route introuvable dans ${fichier}`);
  return m[1];
};

describe('chaque rôle — espace, tableau de bord, profil (permissions réelles)', () => {
  const plotsRead = permissionServeur('backend/src/modules/plots/plots.routes.js', /router\.get\('\/', authorize\('([^']+)'\)/);
  for (const role of ROLES) {
    it(role, () => {
      const perms = permissionsDe(role);
      const espace = getEspaceRoute([role], perms);
      const profil = getUserProfileRoute([role]);
      // ESPACE ≠ PROFIL : le bouton « Espace » n'ouvre jamais le profil.
      assert.notEqual(espace, profil, `${role} : Espace = Profil`);
      assert.notEqual(espace, '/profil', `${role} : Espace → /profil`);
      // Le menu du tiroir est celui de l'espace du rôle, et commence par son TABLEAU DE BORD.
      const def = ESPACES_MOBILE.find((e) => e.id === espaceDeRoute(espace))!;
      const premier = def.groupes[0].items[0].route;
      assert.ok(
        premier === espace ||
        (espace === '/admin/dashboard' && premier === '/admin/dashboard') ||
        (espace === '/super-admin/dashboard' && premier === '/super-admin/dashboard'),
        `${role} : 1re entrée ${premier}`,
      );
      // Espace membre : les raccourcis Parcelles / Cultures ne s'ouvrent qu'avec le droit exigé par le serveur.
      if (espace === ESPACE_MEMBRE) {
        assert.equal(raccourciAutorise(plotsRead, perms), perms.includes(plotsRead), role);
      }
    });
  }

  it('acheteur, fournisseur, transporteur, investisseur : aucun raccourci vers des parcelles (403 serveur)', () => {
    for (const role of ['BUYER', 'SUPPLIER', 'TRANSPORTER', 'INVESTOR']) {
      assert.equal(raccourciAutorise('plots.read', permissionsDe(role)), false, role);
      assert.equal(raccourciAutorise('productions.read', permissionsDe(role)), false, role);
    }
    // D13-F1 (arbitrage du 2026-12-02) : l'agent d'appui n'a plus les droits producteur
    // (moindre privilège) — aucun raccourci vers des parcelles ou des récoltes.
    assert.equal(raccourciAutorise('plots.read', permissionsDe('SUPPORT_AGENT')), false);
    assert.equal(raccourciAutorise('productions.read', permissionsDe('SUPPORT_AGENT')), false);
  });

  it('rôles sans espace métier : atterrissent sur le profil (= Web), « Espace » ouvre le tableau de bord /espace', () => {
    for (const role of ['VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN', 'LIBRARIAN', 'ACADEMIA_ADMIN']) {
      const perms = permissionsDe(role);
      assert.equal(web.getUserInitialRoute({ user: utilisateur(role), permissions: perms }).route, '/app/profile', role);
      assert.equal(getUserInitialRoute({ user: utilisateur(role), permissions: perms } as never).route, '/profil', role);
      assert.equal(getEspaceRoute([role], perms), '/espace', role);
    }
    // Admin privé de admin.dashboard : même règle (espace membre).
    assert.equal(getEspaceRoute(['ADMIN'], []), '/espace');
  });

  it('profil professionnel : même liste de rôles sur Web et Mobile', () => {
    for (const role of ROLES) assert.equal(web.aProfilProfessionnel([role]), aProfilProfessionnel([role]), role);
    // L'agronome : la complétude Backend exige ce profil (ROLES_PROFIL_PROFESSIONNEL) → formulaire présent sur le Web.
    assert.match(lire('backend/src/modules/users/users.service.js'), /ROLES_PROFIL_PROFESSIONNEL = \['AGRONOMIST'\]/);
    const profilWeb = lire('apps/web/src/pages/app/Profile.tsx');
    assert.match(profilWeb, /aProfilProfessionnel\(/);
    assert.match(profilWeb, /professionalProfile: \{/);
  });
});

describe('tableau de bord — mêmes calculs que le Web', () => {
  it('tuile objet { value } du Backend → nombre ; valeur absente ou invalide → 0', () => {
    assert.equal(valeurTuile({ value: 12.5, unit: 'ha', source: 'sum(plots.area_ha)' }), 12.5);
    assert.equal(valeurTuile({ value: 3, source: 'count(plots)' }), 3);
    assert.equal(valeurTuile(7), 7);
    assert.equal(valeurTuile(undefined), 0);
    assert.equal(valeurTuile({ value: 'x' }), 0);
    assert.equal(Number({ value: 3 }) || 0, 0, 'ancien calcul : toujours 0');
  });

  it('série mensuelle = buildMonthlySeries du Web (UTC, ordre, 8 derniers mois)', () => {
    const dates = ['2026-01-15', '2026-01-20', '2026-03-02', null, 'invalide', '2025-12-31T23:30:00Z'];
    assert.deepEqual(serieMensuelle(dates, (d) => d), [
      { label: '2025-12', value: 1 },
      { label: '2026-01', value: 2 },
      { label: '2026-03', value: 1 },
    ]);
    const douze = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-10`);
    assert.equal(serieMensuelle(douze, (d) => d).length, 8);
    assert.equal(serieMensuelle(douze, (d) => d)[0].label, '2026-05');
    // Le Web : même clé AAAA-MM en UTC, même tri, même slice(-8).
    const src = lire('apps/web/src/design-system/components/HorizonDashboard.tsx');
    assert.match(src, /getUTCFullYear\(\)\}-\$\{String\(d\.getUTCMonth\(\) \+ 1\)\.padStart\(2, '0'\)\}/);
    assert.match(src, /\.slice\(-8\)/);
  });

  it('carte : placement identique au Web (GPS, ancre du pays, grille)', () => {
    const [a, b] = placerMarqueurs([
      { id: 'a', code: 'A', label: 'A', tone: 'green', lat: 0, lng: 0 },
      { id: 'b', code: 'B', label: 'B', tone: 'green', lat: 10, lng: 20 },
    ]);
    assert.deepEqual([Math.round(a.x), Math.round(a.y)], [111, 186]);
    assert.deepEqual([Math.round(b.x), Math.round(b.y)], [489, 64]);
    const [ci] = placerMarqueurs([{ id: 'c', code: 'C', label: 'C', tone: 'blue', countryCode: 'ci' }]);
    assert.deepEqual([ci.x, ci.y], [198, 124]);
    const [g0, g5] = placerMarqueurs(Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, code: 'G', label: 'G', tone: 'neutral' as const }))).filter((_, i) => i === 0 || i === 5);
    assert.deepEqual([g0.x, g0.y, g5.x, g5.y], [105, 66, 254, 128]);
    assert.equal(placerMarqueurs(Array.from({ length: 20 }, (_, i) => ({ id: `${i}`, code: 'X', label: 'X', tone: 'green' as const }))).length, 12);
    // Mêmes ancres que le Web.
    assert.match(lire('apps/web/src/design-system/components/HorizonDashboard.tsx'), /CI: \{ x: 198, y: 124 \}/);
  });
});

describe('tiroir — carte d’état = barre latérale Web (AppLayout statusCard)', () => {
  const user = { emailVerified: true, organizations: [{ name: 'Coop A' }] };
  it('dossier incomplet → « Compléter mon profil » (producteur : son profil ; autres : /profil)', () => {
    const completude = { criteria: [{ done: true }, { done: false }] };
    assert.equal(carteEtat(user, completude, 'farmer')?.route, '/farmer/profile');
    for (const espace of ['app', 'organization', 'admin'] as const) assert.equal(carteEtat(user, completude, espace)?.route, '/profil');
    assert.deepEqual(carteEtat(user, completude, 'app')?.titre, { cle: 'ui.dossierComplete', params: { faits: 1, total: 2 } });
  });
  it('dossier complet → vérifié : « Mon profil » ; non vérifié : « Vérifier mon compte » (/verification)', () => {
    const complet = { criteria: [{ done: true }] };
    assert.equal(carteEtat(user, complet, 'app')?.route, '/profil');
    assert.equal(carteEtat({ emailVerified: false, phoneVerified: false }, complet, 'app')?.route, '/verification');
    assert.equal(carteEtat(null, complet, 'app'), null);
  });
  it('le Web applique la même règle (mêmes clés et destinations)', () => {
    const layout = lire('apps/web/src/components/layout/AppLayout.tsx');
    for (const cle of ['dossierComplete', 'completerMonProfil', 'compteVerifie', 'verifierMonCompte']) assert.match(layout, new RegExp(`ui\\.${cle}`));
    assert.match(layout, /ctaTo: espace\?\.id === 'farmer' \? '\/farmer\/profile' : '\/app\/profile'/);
    assert.match(layout, /ctaTo: verifie \? '\/app\/profile' : '\/app\/verification'/);
  });
  it('le tiroir Mobile affiche l’action de l’espace et la carte d’état', () => {
    const menu = lire('apps/Mobile/src/components/app/MenuEspace.tsx');
    assert.match(menu, /def\.cta \?/);
    assert.match(menu, /carteEtat\(user, completude, espace\)/);
  });
});

describe('organisation active (comptes multi-organisations)', () => {
  it('sans localStorage (Android) le choix est conservé en mémoire et envoyé au serveur', () => {
    const ls = (globalThis as { localStorage?: unknown }).localStorage;
    try {
      Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true, writable: true });
      setActiveOrganizationId('org-2');
      assert.equal(getActiveOrganizationId(), 'org-2');
      setActiveOrganizationId(null);
      assert.equal(getActiveOrganizationId(), null);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true, writable: true });
    }
    assert.match(lire('apps/Mobile/src/services/api/http.ts'), /X-Organization-Id/);
    const store = lire('apps/Mobile/src/store/auth.ts');
    assert.match(store, /restaurerOrganisationActive\(\)/);
    assert.match(store, /choisirOrganisationActive\(null\)/);
  });
});

describe('écrans — actions réellement disponibles', () => {
  it('Web « Mes vérifications » : « Nouvelle demande » seulement avec verifications.create', () => {
    const s = lire('apps/web/src/pages/app/Verification.tsx');
    assert.match(s, /verifications\.create/);
    assert.match(s, /action=\{peutDeposer \?/);
    for (const role of ['BUYER', 'TRANSPORTER', 'SUPPLIER', 'INVESTOR']) assert.equal(permissionsDe(role).includes('verifications.create'), false, role);
  });
  it('profil Mobile : bloc Sécurité (mot de passe, déconnexion sûre partagée avec les paramètres)', () => {
    const profil = lire('apps/Mobile/src/app/profil.tsx');
    assert.match(profil, /useDeconnexionSure\(\)/);
    assert.match(profil, /ui\.changerLeMotDePasse/);
    assert.match(lire('apps/Mobile/src/components/settings/PersonalSettings.tsx'), /useDeconnexionSure\(\)/);
    assert.match(lire('apps/Mobile/src/components/settings/useDeconnexionSure.ts'), /listerEcritures\(\)/);
  });
});

describe('action d’espace (bouton vert) — seulement si le serveur l’autorisera', () => {
  it('même permission que le Web (CTA_PERMISSIONS d’AppLayout) pour chaque espace', () => {
    const layout = lire('apps/web/src/components/layout/AppLayout.tsx');
    for (const espace of ESPACES_MOBILE) {
      if (!espace.cta) continue;
      assert.match(layout, new RegExp(`${espace.id}: '${espace.cta.permission.replace('.', '\.')}'`), espace.id);
    }
  });
  const attendu: Record<string, boolean> = {
    SUPER_ADMIN: false, ADMIN: false, MODERATOR: false, FARMER: false,
    COOPERATIVE_ADMIN: false, COOPERATIVE_MEMBER: false, AGRICULTURAL_COMPANY: false,
  };
  for (const [role, visible] of Object.entries(attendu)) {
    it(`${role} : action ${visible ? 'affichée' : 'masquée'} (permissions réelles)`, () => {
      const perms = permissionsDe(role);
      const def = ESPACES_MOBILE.find((e) => e.id === espaceDeRoute(getEspaceRoute([role], perms)))!;
      assert.equal(Boolean(menuPour(def, perms).cta), visible);
    });
  }
});
