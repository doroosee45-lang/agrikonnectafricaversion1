import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
 * Écrans hors V1 RETIRÉS du dépôt (purge V1 du 01/12/2026). Ils ne doivent ni
 * réapparaître, ni être visés par un lien. Liste fermée et explicite.
 */
const ECRANS_RETIRES = [
  'app/admin/agronomic-ranges.tsx', 'app/admin/api-clients.tsx', 'app/admin/devices.tsx',
  'app/admin/lots.tsx', 'app/admin/marketplace.tsx', 'app/admin/orders.tsx', 'app/admin/prices.tsx',
  'app/admin/projects.tsx', 'app/admin/data-products.tsx', 'app/admin/partners.tsx', 'app/admin/rules.tsx',
  'app/admin/sync.tsx', 'app/admin/ai-usage.tsx', 'app/admin/investors.tsx',
  'app/farmer/alerts.tsx', 'app/projets.tsx',
  'app/farmer/plots/[id]/zones.tsx', 'app/farmer/plots/[id]/sensors.tsx', 'app/farmer/plots/[id]/satellite.tsx',
  'app/farmer/plots/[id]/precision-report.tsx', 'app/farmer/plots/[id]/plan.tsx',
  'app/farmer/plots/[id]/rotation.tsx', 'app/farmer/plots/[id]/recommendations.tsx',
  'app/public-site/agriculture/[country].tsx',
  // Audit WM-F7 — écrans admin orphelins (statiques ou sans entrée de menu, sans équivalent Web).
  'app/admin/compliance.tsx', 'app/admin/moderation.tsx', 'app/admin/jobs.tsx',
  'app/admin/operations.tsx', 'app/admin/messages.tsx',
];
/**
 * Écrans hors V1 CONSERVÉS : uniquement des redirections, vers lesquelles aucun
 * lien ne doit mener. Consentement SMS (alertes V3) : la route renvoie vers les
 * notifications pour qu'un ancien lien profond n'aboutisse pas sur « introuvable ».
 */
const ECRANS_HORS_V1 = new Set(['app/notifications/sms-consent.tsx']);
/** Liens de contenu tolérés vers un écran hors V1. Liste fermée, VIDE depuis la purge. */
const LIENS_CONTENU_A_ARBITRER = new Set<string>();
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
    // Garde-fou de lecture : le client d'API V1 est bien analysé (≈ 120 méthodes après la purge).
    assert.ok(CHEMINS.size > 100, `client lu : ${CHEMINS.size} méthodes`);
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

  it('les écrans hors V1 retirés n’existent plus', () => {
    const presents = ECRANS_RETIRES.filter((f) => existsSync(join(SRC, f)));
    assert.deepEqual(presents, []);
  });

  it('audit WM-F7 — aucune table de droits ne référence un écran admin supprimé', () => {
    const nav = lire(join(SRC, 'lib/space-nav.ts'));
    const web = lire(join(SRC, '../../web/src/components/layout/AppLayout.tsx'));
    for (const route of ['/admin/compliance', '/admin/moderation', '/admin/jobs', '/admin/operations', '/admin/messages']) {
      assert.ok(!nav.includes(`'${route}'`), `space-nav.ts → ${route}`);
      assert.ok(!web.includes(`'${route}'`), `AppLayout.tsx → ${route}`);
    }
  });

  it('audit WM-F7 — le code mort /public/lots (TraceSection, usePublicLot, publicApi.lot) est retiré', () => {
    assert.ok(!lire(join(SRC, 'components/public-site/home/DataSections.tsx')).includes('TraceSection'));
    assert.ok(!lire(join(SRC, 'hooks/usePublicData.ts')).includes('usePublicLot'));
    assert.ok(!lire(join(SRC, 'services/api/endpoints.ts')).includes('/public/lots'));
    assert.ok(!lire(join(SRC, '../../web/src/services/endpoints.ts')).includes('/public/lots'));
  });

  it('aucun lien ne mène à un écran hors V1 (retiré ou conservé en redirection)', () => {
    const cibles = [...ECRANS_RETIRES, ...ECRANS_HORS_V1].map((f) => ({ route: routeDe(f), re: new RegExp(`['\`]${routeDe(f)}(?:[?'\`]|$)`) }));
    const fautes: string[] = [];
    const arbitrees: string[] = [];
    for (const f of fichiers(SRC)) {
      if (ECRANS_HORS_V1.has(rel(f))) continue;
      // Le client d'API contient des chemins BACKEND (ex. `GET /admin/jobs`, encore
      // monté et lu par le tableau de bord), pas des liens d'écran : ils sont
      // contrôlés par le test « aucun écran … n'appelle une route non montée ».
      if (rel(f).startsWith('services/api/')) continue;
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
    // Plus aucun appel : l'écran réel et son client d'API sont retirés.
    assert.doesNotMatch(ecran, /smsConsentApi|useQuery|useMutation/);
    assert.doesNotMatch(lire(join(SRC, 'services/api/endpoints.ts')), /smsConsentApi|\/sms\/consent/);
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
