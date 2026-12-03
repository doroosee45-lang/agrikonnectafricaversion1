import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PERMISSIONS, can } from '../../../backend/src/shared/permissions.js';
import * as web from '../../web/src/lib/redirects.ts';
import {
  aProfilProfessionnel,
  getEspaceRoute,
  getUserInitialRoute,
  getUserProfileRoute,
  getUserSettingsRoute,
} from '../src/lib/redirects.ts';
import { ESPACES_MOBILE, EQUIVALENTS_WEB, espaceCourant, espaceDeRoute, menuPour, routesEspace } from '../src/lib/space-nav.ts';
import { canShowFarmerNavigation } from '../src/lib/farmer-navigation.ts';

/**
 * RÔLES ↔ ESPACES ↔ TABLEAUX DE BORD ↔ PROFILS ↔ MENUS, pour les 25 rôles,
 * avec les PERMISSIONS RÉELLES du Backend (backend/src/shared/permissions.js).
 * Règles vérifiées : logique et destinations — pas le rendu sur appareil.
 */
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const APP = join(SRC, 'app');
const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
const ecrans = fichiers(APP)
  .filter((f) => !/_layout\.tsx$/.test(f) && !/\+not-found/.test(f))
  .map((f) => relative(APP, f).split(sep).join('/').replace(/\.tsx?$/, ''))
  .map((r) => r.split('/').filter((s) => !/^\(.*\)$/.test(s)))
  .map((s) => (s[s.length - 1] === 'index' ? s.slice(0, -1) : s));
const existe = (url: string) => {
  const segs = url.split('?')[0].split('/').filter(Boolean);
  return ecrans.some((r) => r.length === segs.length && r.every((s, i) => /^\[.*\]$/.test(s) || s === segs[i]));
};

const ROLES = [
  'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'FARMER', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'AGRONOMIST', 'INVESTOR', 'LAB_PARTNER', 'API_CLIENT',
  'PUBLIC_USER', 'VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN',
  'LIBRARIAN', 'ACADEMIA_ADMIN',
];
const ESPACE_MEMBRE = ['BUYER', 'SUPPLIER', 'TRANSPORTER', 'LAB_PARTNER', 'INVESTOR', 'API_CLIENT', 'PUBLIC_USER'];
const SANS_ESPACE = ['VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN', 'LIBRARIAN', 'ACADEMIA_ADMIN'];

const permissionsDe = (role: string) => Object.keys(PERMISSIONS).filter((p) => can([role], p));
const utilisateur = (role: string) => ({
  status: 'ACTIVE', email: 'x@example.org', emailVerified: true, firstName: 'A', lastName: 'B',
  organizations: [{ id: 'o1', roles: [role] }],
});
const versMobile = (route: string) => EQUIVALENTS_WEB[route] ?? route;
const espace = (id: string) => ESPACES_MOBILE.find((e) => e.id === id)!;
const routesMenu = (id: string, perms: string[], roles: string[]) =>
  routesEspace(menuPour(espace(id), perms, id === 'farmer' ? (r) => !r.startsWith('/farmer') || r === '/farmer' || canShowFarmerNavigation(r, roles, perms) : undefined));

describe('chaque rôle — atterrissage, espace, profil, paramètres (permissions réelles du Backend)', () => {
  for (const role of ROLES) {
    it(role, () => {
      const perms = permissionsDe(role);
      const atterrissage = getUserInitialRoute({ user: utilisateur(role), permissions: perms }).route;
      const atterrissageWeb = web.getUserInitialRoute({ user: utilisateur(role), permissions: perms }).route;
      assert.equal(atterrissage, versMobile(atterrissageWeb), `${role} : atterrissage Mobile ≠ Web`);

      // Bouton « Espace » de la barre du bas = l'espace d'atterrissage (jamais déduit des permissions d'écriture).
      // Exception voulue : un rôle SANS espace métier atterrit sur son profil (écran sûr, comme le Web),
      // mais « Espace » ouvre le tableau de bord de l'espace membre — jamais le profil.
      const espaceAttendu = atterrissage === '/profil' ? '/espace' : atterrissage;
      assert.equal(getEspaceRoute([role], perms), espaceAttendu, `${role} : « Espace » ≠ espace du rôle`);
      assert.notEqual(getEspaceRoute([role], perms), getUserProfileRoute([role]), `${role} : « Espace » = « Profil »`);

      const profil = getUserProfileRoute([role]);
      const parametres = getUserSettingsRoute([role], perms);
      for (const cible of [atterrissage, profil, parametres]) assert.ok(existe(cible), `${role} : écran absent ${cible}`);

      // Profil Mobile = profil Web (traduit), sauf l'investisseur dont la page Web n'existe pas (anomalie Web corrigée).
      assert.equal(profil, versMobile(web.getProfileRoute(utilisateur(role))), `${role} : profil Mobile ≠ Web`);

      // DISTINCTION espace / profil : un rôle doté d'un espace n'atterrit jamais sur son profil.
      if (!SANS_ESPACE.includes(role)) assert.notEqual(atterrissage, profil, `${role} : l'espace est remplacé par le profil`);

      // Le menu de l'espace ouvre le tableau de bord en premier et ne mène qu'à des écrans existants.
      const id = espaceDeRoute(atterrissage);
      const menu = routesMenu(id, perms, [role]);
      assert.ok(menu.length > 0, `${role} : menu vide`);
      for (const r of menu) assert.ok(existe(r), `${role} : entrée de menu sans écran ${r}`);
    });
  }
});

describe('espace membre (TRANSPORTER, BUYER et rôles sans espace métier V1)', () => {
  for (const role of ESPACE_MEMBRE) {
    it(`${role} : tableau de bord /espace, profil /profil distinct, menu = barre latérale Web « app »`, () => {
      const perms = permissionsDe(role);
      assert.equal(getUserInitialRoute({ user: utilisateur(role), permissions: perms }).route, '/espace');
      assert.equal(getUserProfileRoute([role]), '/profil');
      // D8 (arbitrage du 2026-12-02) : Messages et Appels seulement pour les rôles qui détiennent
      // messages.read / calls.join côté serveur — jamais un lien menant à 403.
      const avecCommunication = ['BUYER', 'SUPPLIER', 'TRANSPORTER', 'LAB_PARTNER'].includes(role);
      assert.deepEqual(
        routesMenu('app', perms, [role]),
        avecCommunication
          ? ['/espace', '/profil', '/messages', '/calls', '/notifications']
          : ['/espace', '/profil', '/notifications'],
      );
      for (const [route, permission] of [['/messages', 'messages.read'], ['/calls', 'calls.join']]) {
        assert.equal(routesMenu('app', perms, [role]).includes(route), perms.includes(permission), `${role} : ${route} ↔ ${permission}`);
      }
      // Aucun faux accès V2 (aucune API en V1).
      for (const r of routesMenu('app', perms, [role])) assert.doesNotMatch(r, /market|order|transport|listing|invest|lot/);
    });
  }
  it('TRANSPORTER et BUYER : profil professionnel complémentaire proposé, paramètres professionnels', () => {
    for (const role of ['TRANSPORTER', 'BUYER']) {
      assert.ok(aProfilProfessionnel([role]));
      assert.equal(getUserSettingsRoute([role]), '/professional/settings');
      assert.ok(existe('/professional/profile') && existe('/professional/settings'));
    }
  });
  it('les écrans de l’espace membre existent et sont distincts (tableau de bord, profil, vérifications)', () => {
    for (const r of ['/espace', '/profil', '/verification']) assert.ok(existe(r), r);
    const espaceSrc = readFileSync(join(APP, 'espace.tsx'), 'utf8');
    const profilSrc = readFileSync(join(APP, 'profil.tsx'), 'utf8');
    // Tableau de bord : données d'activité ; profil : formulaire d'informations personnelles.
    assert.match(espaceSrc, /messagingApi\.conversations\(/);
    assert.match(espaceSrc, /dashboardApi\.farmer\(/);
    assert.doesNotMatch(espaceSrc, /orderApi|listingApi/);
    assert.match(profilSrc, /methode: 'PATCH',\s*url: '\/me'/);
    assert.doesNotMatch(profilSrc, /messagingApi|notificationApi/);
  });
});

describe('FARMER — menu, emplacement, navigation', () => {
  const perms = permissionsDe('FARMER');
  it('menu = barre latérale Web « Mon exploitation », dans le même ordre (droits du producteur)', () => {
    assert.deepEqual(routesMenu('farmer', perms, ['FARMER']), [
      '/farmer/dashboard', '/farmer/farms', '/farmer/plots', '/farmer/productions', '/organization',
      // Messages et Appels pour les 8 rôles V1 (décision du 2026-12-01, commit 1d310f1), même ordre que le Web.
      '/farmer/soil', '/farmer/profile', '/messages', '/calls', '/notifications',
    ]);
  });
  it('bouton ☰ en haut à GAUCHE (avant l’identité), tiroir partagé depuis la gauche', () => {
    const header = readFileSync(join(SRC, 'components', 'farmer', 'FarmerHeader.tsx'), 'utf8');
    const menu = header.indexOf('icon="menu-outline"');
    const identite = header.indexOf("router.push('/farmer/profile')} style={styles.identity}");
    assert.ok(menu !== -1 && identite !== -1 && menu < identite, 'le bouton ☰ doit précéder l’identité');
    assert.match(header, /<MenuEspace espace="farmer"/);
    const tiroir = readFileSync(join(SRC, 'components', 'app', 'MenuEspace.tsx'), 'utf8');
    assert.match(tiroir, /SlideInLeft/);
    assert.match(tiroir, /flexDirection: 'row'/);
  });
  it('hors de /farmer (messages, notifications) : l’espace reste celui du producteur', () => {
    assert.equal(getEspaceRoute(['FARMER'], perms), '/farmer/dashboard');
    assert.equal(espaceCourant('/messages', espaceDeRoute(getEspaceRoute(['FARMER'], perms))), 'farmer');
    assert.equal(getUserProfileRoute(['FARMER']), '/farmer/profile');
  });
});

describe('COOPERATIVE_MEMBER et AGRICULTURAL_COMPANY — espace organisation', () => {
  it('« Espace » mène à l’organisation même sans organizations.write', () => {
    for (const role of ['COOPERATIVE_MEMBER', 'AGRICULTURAL_COMPANY', 'COOPERATIVE_ADMIN']) {
      const expected = role === 'COOPERATIVE_MEMBER' ? '/cooperative-member/dashboard'
        : role === 'AGRICULTURAL_COMPANY' ? '/company/dashboard'
        : '/cooperative/dashboard';
      assert.equal(getEspaceRoute([role], permissionsDe(role)), expected, role);
      assert.equal(getUserProfileRoute([role]), '/organization/profile', role);
    }
  });
});

describe('SUPERADMIN — non-régression', () => {
  const tout = ['*'];
  const ADMIN_COCKPIT = [
    // Messages et Appels pour les 8 rôles V1 (décision du 2026-12-01, commit 1d310f1), même place que le Web.
    // Messages du contact direct (2026-12-03) : permission `admin.contact`, SUPER_ADMIN et ADMIN.
    '/admin/dashboard', '/admin/verifications', '/admin/cooperatives', '/admin/audit', '/admin/contact-messages', '/profil',
    '/messages', '/calls', '/notifications',
  ];
  it('menu Admin compact (permissions « * » et permissions réelles du SUPER_ADMIN)', () => {
    assert.deepEqual(routesMenu('admin', tout, ['SUPER_ADMIN']), ADMIN_COCKPIT);
    assert.deepEqual(routesMenu('admin', permissionsDe('SUPER_ADMIN'), ['SUPER_ADMIN']), ADMIN_COCKPIT);
  });
  it('atterrissage /admin/dashboard ; bouton « Espace » de la barre du bas toujours vers /admin', () => {
    // GET /me/permissions renvoie la liste détaillée (users.service.js), jamais « * ».
    assert.equal(getUserInitialRoute({ user: utilisateur('SUPER_ADMIN'), permissions: permissionsDe('SUPER_ADMIN') }).route, '/super-admin/dashboard');
    const nav = readFileSync(join(SRC, 'components', 'app', 'RolePersistentNav.tsx'), 'utf8');
    assert.match(nav, /espaceRole === '\/admin\/dashboard' \? '\/admin' : espaceRole/);
    assert.ok(existe('/admin'));
  });
  it('MODERATOR : même filtrage que la barre latérale Web (seul le tableau de bord est autorisé)', () => {
    assert.deepEqual(routesMenu('admin', permissionsDe('MODERATOR'), ['MODERATOR']), ['/admin/dashboard']);
  });
  it('Messages de contact : visibles pour ADMIN, jamais pour MODERATOR ni SUPPORT_AGENT', () => {
    assert.ok(routesMenu('admin', permissionsDe('ADMIN'), ['ADMIN']).includes('/admin/contact-messages'));
    assert.ok(existe('/admin/contact-messages'));
    for (const role of ['MODERATOR', 'SUPPORT_AGENT']) {
      assert.ok(!permissionsDe(role).includes('admin.contact'), role);
    }
  });
  it('ADMIN sans admin.settings : pas d’entrée « Paramètres système »', () => {
    const perms = permissionsDe('ADMIN').filter((p) => p !== 'admin.settings');
    assert.ok(!routesMenu('admin', perms, ['ADMIN']).includes('/admin/settings'));
  });
});

describe('navigation transversale — barre du bas et en-têtes', () => {
  const nav = readFileSync(join(SRC, 'components', 'app', 'RolePersistentNav.tsx'), 'utf8');
  const entete = readFileSync(join(SRC, 'components', 'app', 'AppHeader.tsx'), 'utf8');
  it('« Espace » et « Profil » viennent du rôle, plus des permissions d’écriture', () => {
    assert.match(nav, /getEspaceRoute\(roles, permissions\)/);
    assert.match(nav, /route: profileRoute/);
    assert.doesNotMatch(nav, /has\("organizations\.write"\)|has\("cooperatives\.write"\)/);
  });
  it('en-tête des espaces : bouton ☰ en premier (en haut à gauche), comme le Web', () => {
    const menu = entete.indexOf('icon="menu-outline"');
    const retour = entete.indexOf('icon="chevron-back"');
    assert.ok(menu !== -1 && retour !== -1 && menu < retour);
    assert.match(entete, /<MenuEspace espace=\{espace\}/);
  });
});
