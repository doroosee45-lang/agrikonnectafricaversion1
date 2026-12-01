import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * PÉRIMÈTRE V1 — aucun écran V1 n'appelle une route absente du Core API V1,
 * et aucun lien ne mène aux écrans V2-V5 encore présents dans le dépôt.
 *
 * Source de vérité des routes : les préfixes réellement montés par
 * `backend/src/routes/index.js` (même routeur que le Core API qui tourne).
 * Vérifié aussi sur le Core API réel (sonde sans jeton : 404 « Route
 * introuvable » pour /sms, /alerts, /lots, /projects, /insights…).
 */
const ICI = fileURLToPath(new URL('.', import.meta.url));
const RACINE = join(ICI, '..', '..', '..');
const SRC = join(ICI, '..', 'src');
const APP = join(SRC, 'app');
const lire = (f: string) => readFileSync(f, 'utf8');
const rel = (f: string) => relative(SRC, f).split(sep).join('/');

const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : [],
  );

/**
 * Préfixes montés : `router.use("/plots", …)` → `plots`. Plus `health`, monté par
 * `app.js` hors du routeur (`${apiPrefix}/health`, 200 sur le Core API réel).
 */
const PREFIXES = new Set([
  ...[...lire(join(RACINE, 'backend/src/routes/index.js')).matchAll(/router\.use\(\s*(\[[^\]]*\]|["'][^"']+["'])/g)]
    .flatMap((m) => [...m[1].matchAll(/["']\/([^/"']+)/g)].map((x) => x[1])),
  ...(/\$\{env\.apiPrefix\}\/health/.test(lire(join(RACINE, 'backend/src/app.js'))) ? ['health'] : []),
]);

/** `xxxApi.methode` → chemin appelé, d'après le client `endpoints.ts`. */
const CHEMINS = new Map<string, string>();
for (const [, nom, corps] of lire(join(SRC, 'services/api/endpoints.ts')).matchAll(/export const (\w+)\s*=\s*\{([\s\S]*?)\n\};/g)) {
  for (const m of corps.matchAll(/\n\s*(?:\/\*[\s\S]*?\*\/\s*)?(\w+)\s*:\s*\([^)]*\)[^=]*=>\s*\n?\s*api\.(?:get|post|patch|put|delete)\s*(?:<[^>]*(?:<[^>]*>[^>]*)*>)?\s*\(\s*(['`])(\/[^'`]*)\2/g)) {
    CHEMINS.set(`${nom}.${m[1]}`, m[3]);
  }
}
const nonMonte = (chemin: string) => !PREFIXES.has(chemin.split('/')[1]?.replace(/\$\{.*$/, '') ?? '');

/**
 * Écrans hors V1 CONSERVÉS dans le dépôt (plan de nettoyage, lot S7 non
 * autorisé) : ils restent, mais rien n'y mène. Liste fermée et explicite.
 */
const ECRANS_HORS_V1 = new Set([
  'app/admin/agronomic-ranges.tsx', 'app/admin/api-clients.tsx', 'app/admin/devices.tsx',
  'app/admin/lots.tsx', 'app/admin/marketplace.tsx', 'app/admin/orders.tsx', 'app/admin/prices.tsx',
  'app/admin/projects.tsx', 'app/farmer/alerts.tsx', 'app/projets.tsx',
  'app/farmer/plots/[id]/zones.tsx', 'app/farmer/plots/[id]/sensors.tsx', 'app/farmer/plots/[id]/satellite.tsx',
  'app/farmer/plots/[id]/precision-report.tsx', 'app/farmer/plots/[id]/plan.tsx',
  'app/farmer/plots/[id]/rotation.tsx', 'app/farmer/plots/[id]/recommendations.tsx',
  'app/public-site/agriculture/[country].tsx',
  // Consentement SMS (alertes V3) : écran conservé en export nommé, la route redirige.
  'app/notifications/sms-consent.tsx',
]);
/**
 * À ARBITRER (décision de contenu public, docs/PLAN_NETTOYAGE_V1.md §11.5 : retirer
 * les services V2-V5 ou les afficher « à venir ») : accroches marketing de l'accueil
 * vers « Projets » (V4). Liste fermée : tout NOUVEAU lien fait échouer le test.
 */
const LIENS_CONTENU_A_ARBITRER = new Set([
  'components/public-site/home/HeroCarousel.tsx → /projets',
  'components/public-site/home/ServicesSection.tsx → /projets',
  'components/public-site/home/WebHomeSections.tsx → /projets',
  'lib/platform.ts → /projets',
]);
const routeDe = (f: string) =>
  '/' + f.replace(/^app\//, '').replace(/\.tsx$/, '').replace(/\/index$/, '').replace(/\[[^\]]+\]/g, '[^/]+');

describe('périmètre V1 — appels au Core API', () => {
  it('le routeur Backend est bien lu (préfixes V1 présents, préfixes retirés absents)', () => {
    for (const p of ['auth', 'me', 'farms', 'plots', 'productions', 'cooperatives', 'notifications', 'messaging', 'dashboard', 'verifications']) {
      assert.ok(PREFIXES.has(p), p);
    }
    for (const p of ['sms', 'alerts', 'lots', 'projects', 'insights', 'orders', 'transport', 'listings', 'certifications']) {
      assert.ok(!PREFIXES.has(p), p);
    }
    assert.ok(CHEMINS.size > 200, `client lu : ${CHEMINS.size} méthodes`);
  });

  it('aucun écran ni composant V1 n’appelle une route non montée', () => {
    const fautes: string[] = [];
    for (const f of [...fichiers(APP), ...fichiers(join(SRC, 'components'))]) {
      if (ECRANS_HORS_V1.has(rel(f))) continue;
      for (const m of lire(f).matchAll(/\b(\w+Api)\s*\.\s*(\w+)\s*\(/g)) {
        const chemin = CHEMINS.get(`${m[1]}.${m[2]}`);
        if (chemin && nonMonte(chemin)) fautes.push(`${rel(f)} → ${m[1]}.${m[2]} (${chemin})`);
      }
    }
    assert.deepEqual(fautes, []);
  });

  it('aucun lien ne mène à un écran hors V1 conservé', () => {
    const cibles = [...ECRANS_HORS_V1].map((f) => ({ route: routeDe(f), re: new RegExp(`['\`]${routeDe(f)}(?:[?'\`]|$)`) }));
    const fautes: string[] = [];
    const arbitrees: string[] = [];
    for (const f of fichiers(SRC)) {
      if (ECRANS_HORS_V1.has(rel(f))) continue;
      const s = lire(f);
      for (const { route, re } of cibles) {
        if (!re.test(s)) continue;
        const cle = `${rel(f)} → ${route}`;
        (LIENS_CONTENU_A_ARBITRER.has(cle) ? arbitrees : fautes).push(cle);
      }
    }
    assert.deepEqual(fautes, []);
    // L'exception reste exacte : un lien arbitré disparu doit être retiré de la liste.
    assert.deepEqual(arbitrees.sort(), [...LIENS_CONTENU_A_ARBITRER].sort());
  });
});

describe('périmètre V1 — corrections ciblées', () => {
  it('consentement SMS : la route redirige vers les notifications, aucun bouton n’y mène', () => {
    const ecran = lire(join(APP, 'notifications/sms-consent.tsx'));
    assert.match(ecran, /export default function SmsConsentHorsV1\(\) \{\s*return <Redirect href="\/notifications" \/>;/);
    for (const f of ['app/notifications/index.tsx', 'components/settings/PersonalSettings.tsx']) {
      assert.doesNotMatch(lire(join(SRC, f)), /sms-consent/, f);
    }
  });

  it('tableau de bord producteur : plus d’alertes V3 (ni appel, ni tuile « RAS », ni lien)', () => {
    const s = lire(join(APP, 'farmer/(tabs)/index.tsx'));
    assert.doesNotMatch(s, /alertApi|\/farmer\/alerts|'RAS'/);
  });

  it('fiche parcelle : seul le module V1 « Sol » est proposé', () => {
    const s = lire(join(APP, 'farmer/plots/[id].tsx'));
    const modules = [...s.matchAll(/router\.push\(`\/farmer\/plots\/\$\{id\}\/([\w-]+)`\)/g)].map((m) => m[1]);
    assert.deepEqual(modules, ['soil']);
  });
});
