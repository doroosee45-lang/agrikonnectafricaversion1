import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getUserProfileRoute, getUserSettingsRoute } from '../src/lib/redirects.ts';

/**
 * Chaque chemin STATIQUE passé à router.push / replace / navigate, `href` ou
 * `pathname` doit correspondre à un écran d'Expo Router (groupes `( )` et
 * `index` ignorés, `[param]` = segment variable). Trouvé à l'audit :
 * `/demandes` (place de marché) n'existait pas → `/requests`.
 */
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const APP = join(SRC, 'app');

const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : [],
  );

const routes = fichiers(APP)
  .filter((f) => !/_layout\.tsx$/.test(f) && !/\+not-found/.test(f))
  .map((f) => relative(APP, f).split(sep).join('/').replace(/\.tsx?$/, ''))
  .map((r) => r.split('/').filter((s) => !/^\(.*\)$/.test(s)))
  .map((s) => (s[s.length - 1] === 'index' ? s.slice(0, -1) : s));

const existe = (url: string) => {
  const segs = url.replace(/[?#].*$/, '').split('/').filter(Boolean);
  return routes.some((r) => r.length === segs.length && r.every((s, i) => /^\[.*\]$/.test(s) || s === segs[i]));
};

/**
 * Lien « mot fixe » capturé par un segment dynamique : `/organization/offers`
 * n'a pas d'écran `offers`, mais `organization/[id]` l'accepte → l'écran
 * appelle `GET /organizations/offers` (422). Un identifiant réel n'est jamais
 * un mot en minuscules : un tel lien est un écran manquant.
 */
const captureParUnMot = (url: string) => {
  const segs = url.replace(/[?#].*$/, '').split('/').filter(Boolean);
  const statique = routes.some((r) => r.length === segs.length && r.every((s, i) => s === segs[i]));
  if (statique) return false;
  return routes.some(
    (r) =>
      r.length === segs.length &&
      r.every((s, i) => /^\[.*\]$/.test(s) || s === segs[i]) &&
      // Seul le paramètre générique [id] (identifiant de base de données) : un
      // [slug] ou un [serviceId] de catalogue est un mot par nature.
      r.some((s, i) => s === '[id]' && /^[a-z]+(-[a-z]+)*$/.test(segs[i])),
  );
};

describe('navigation — liens statiques', () => {
  it('sépare le profil personnel du profil et des paramètres de l’organisation', () => {
    // Parité Web (getProfileRoute) : coopérative → profil de l'organisation.
    const roles = ['COOPERATIVE_ADMIN'];
    assert.equal(getUserProfileRoute(roles), '/organization/profile');
    assert.equal(getUserSettingsRoute(roles), '/settings');
  });

  it('oriente les profils et paramètres individuels selon le métier', () => {
    assert.equal(getUserProfileRoute(['FARMER']), '/farmer/profile');
    assert.equal(getUserSettingsRoute(['FARMER']), '/farmer/settings');
    // Comme le Web (/app/profile) : profil de l'espace membre ; le profil professionnel
    // (écran Mobile complémentaire) est proposé depuis ce profil et depuis /espace.
    assert.equal(getUserProfileRoute(['AGRONOMIST']), '/profil');
    assert.equal(getUserSettingsRoute(['AGRONOMIST']), '/professional/settings');
  });

  it('n’ouvre les paramètres plateforme qu’avec la permission admin dédiée', () => {
    assert.equal(getUserSettingsRoute(['ADMIN']), '/settings');
    assert.equal(getUserSettingsRoute(['ADMIN'], ['admin.settings']), '/admin/settings');
  });

  it('chaque lien statique mène à un écran existant', () => {
    const casses: string[] = [];
    // Aussi les propriétés de navigation `route:` / `ctaHref:` (menus, carrousels, sections) :
    // elles ont laissé passer des liens vers des écrans V2-V5 retirés.
    const motif = /(?:router\.(?:push|replace|navigate)\(\s*|href[:=]\s*\{?\s*|pathname:\s*|\b(?:route|ctaHref):\s*)(['"`])(\/[^'"`$]*)\1/g;
    for (const f of fichiers(SRC)) {
      const s = readFileSync(f, 'utf8');
      for (const m of s.matchAll(motif)) {
        if (!existe(m[2]) || captureParUnMot(m[2])) casses.push(`${m[2]} (${relative(SRC, f).split(sep).join('/')})`);
      }
    }
    assert.ok(routes.length > 100, `relevé des écrans incomplet : ${routes.length}`);
    assert.deepEqual(casses, []);
  });

  it('les boutons « Nouvelle parcelle » de l’accueil ouvrent le formulaire, pas la liste', () => {
    const accueil = readFileSync(join(APP, 'farmer', '(tabs)', 'index.tsx'), 'utf8');
    const appels = [...accueil.matchAll(/t\('farmer\.newPlot'\)[^\n]*router\.push\('([^']+)'\)/g)].map((m) => m[1]);
    assert.ok(appels.length >= 2, 'boutons « Nouvelle parcelle » introuvables');
    for (const cible of appels) assert.equal(cible, '/farmer/plots/create');
  });

  it('rend accessibles depuis le menu mobile les routes Farmer de la navigation Web', () => {
    // Le menu Farmer est désormais le miroir partagé de la barre latérale Web
    // (space-nav, espace « farmer »), ouvert par FarmerHeader via MenuEspace.
    const header = readFileSync(join(SRC, 'components', 'farmer', 'FarmerHeader.tsx'), 'utf8');
    assert.match(header, /<MenuEspace espace="farmer"/);
    const navigation = readFileSync(join(SRC, 'lib', 'space-nav.ts'), 'utf8');
    const destinations = [...navigation.matchAll(/route:\s*'(\/farmer(?:\/[^']*)?)'/g)].map((match) => match[1]);
    // Navigation Farmer de la V1 (apps/web/src/lib/space-nav.ts) ; la création de
    // parcelle est ouverte par les boutons « Nouvelle parcelle ». Lots, export,
    // projets, capteurs et synchronisation (V2-V5) ont été retirés avec leurs écrans.
    const V1 = ['/farmer/dashboard', '/farmer/farms', '/farmer/plots', '/farmer/productions', '/farmer/soil', '/farmer/profile'];
    for (const route of V1) assert.ok(destinations.includes(route), `entrée du menu Farmer manquante : ${route}`);
    for (const destination of destinations) assert.ok(existe(destination), `route Farmer absente : ${destination}`);
    for (const route of ['/organization', '/notifications', '/messages']) assert.ok(existe(route), `route transversale absente : ${route}`);
  });
});
