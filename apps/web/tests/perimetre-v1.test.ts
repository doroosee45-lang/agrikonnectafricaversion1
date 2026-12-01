import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * PÉRIMÈTRE V1 (Web) — aucun écran routé n'appelle une route absente du Core
 * API V1, et aucun lien interne ne mène à une page inexistante.
 *
 * Source des routes API : préfixes montés par `backend/src/routes/index.js`
 * (vérifié aussi sur le Core API réel : 404 « Route introuvable » pour /sms,
 * /alerts, /lots, /certifications, /insights…). Source des pages : App.tsx.
 */
const SRC = join(__dirname, '..', 'src');
const RACINE = join(__dirname, '..', '..', '..');
const lire = (f: string) => readFileSync(f, 'utf8');
const rel = (f: string) => relative(SRC, f).split(sep).join('/');
const fichiers = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? fichiers(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });

const PREFIXES = new Set([
  ...[...lire(join(RACINE, 'backend/src/routes/index.js')).matchAll(/router\.use\(\s*(\[[^\]]*\]|["'][^"']+["'])/g)]
    .flatMap((m) => [...m[1].matchAll(/["']\/([^/"']+)/g)].map((x) => x[1])),
  // `${apiPrefix}/health` est monté par app.js, hors du routeur.
  ...(/\$\{env\.apiPrefix\}\/health/.test(lire(join(RACINE, 'backend/src/app.js'))) ? ['health'] : []),
]);

const CHEMINS = new Map<string, string>();
for (const [, nom, corps] of lire(join(SRC, 'services/endpoints.ts')).matchAll(/export const (\w+)\s*=\s*\{([\s\S]*?)\n\};/g)) {
  for (const m of corps.matchAll(/\n\s*(?:\/\*[\s\S]*?\*\/\s*)?(\w+)\s*:\s*\([^)]*\)[^=]*=>\s*\n?\s*api\.(?:get|post|patch|put|delete)\s*(?:<[^>]*(?:<[^>]*>[^>]*)*>)?\s*\(\s*(['`])(\/[^'`]*)\2/g)) {
    CHEMINS.set(`${nom}.${m[1]}`, m[3]);
  }
}
const nonMonte = (chemin: string) => !PREFIXES.has(chemin.split('/')[1]?.replace(/\$\{.*$/, '') ?? '');

/** Fichiers hors V1 conservés, sans aucun lien vers eux (ou non routés). Liste fermée. */
const HORS_V1 = new Map([
  ['pages/app/SmsConsent.tsx', 'consentement SMS (alertes V3) : export nommé non routé, la route redirige'],
  ['pages/public/AgricultureCountry.tsx', 'pilotage territorial (/insights, hors V1) : plus aucun lien'],
  ['pages/admin/Compliance.tsx', 'À ARBITRER : certifications (V3) dans le menu SuperAdmin, non modifié'],
]);

/** Liens morts connus, hors de mes fichiers ou en attente d'une décision. Liste fermée. */
const LIENS_A_ARBITRER = new Set([
  // Page `MapPage.tsx` en cours chez l'autre contributeur (non routée dans App.tsx à ce jour).
  'components/layout/Footer.tsx → /public/map',
  'components/layout/Header.tsx → /public/map',
  // Contenu public V2-V5 (docs/PLAN_NETTOYAGE_V1.md §11.5) ; Home.tsx appartient à l'autre contributeur.
  'lib/platform.ts → /public/lots/demo',
  'lib/platform.ts → /market',
  'lib/platform.ts → /investment',
  'lib/platform.ts → /insights',
  'lib/platform.ts → /ai/assistant',
  'pages/public/Home.tsx → /public/lots/demo',
  'pages/public/Home.tsx → /public/projects',
]);

const app = lire(join(SRC, 'App.tsx'));
const motifs = [...app.matchAll(/path="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((r) => r !== '*')
  .map((r) => new RegExp('^' + r.replace(/\/$/, '').replace(/:[^/]+/g, '[^/]+') + '/?$'));

describe('périmètre V1 (Web) — appels au Core API', () => {
  it('le routeur Backend est bien lu', () => {
    for (const p of ['auth', 'me', 'farms', 'plots', 'productions', 'cooperatives', 'notifications', 'dashboard']) expect(PREFIXES.has(p), p).toBe(true);
    for (const p of ['sms', 'alerts', 'lots', 'certifications', 'insights', 'orders', 'transport']) expect(PREFIXES.has(p), p).toBe(false);
    expect(CHEMINS.size).toBeGreaterThan(200);
  });

  it('aucun écran ni composant V1 n’appelle une route non montée', () => {
    const fautes: string[] = [];
    for (const f of fichiers(SRC)) {
      if (HORS_V1.has(rel(f)) || /services[\\/]/.test(rel(f))) continue;
      for (const m of lire(f).matchAll(/\b(\w+Api)\s*\.\s*(\w+)\s*\(/g)) {
        const chemin = CHEMINS.get(`${m[1]}.${m[2]}`);
        if (chemin && nonMonte(chemin)) fautes.push(`${rel(f)} → ${m[1]}.${m[2]} (${chemin})`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it('le consentement SMS n’est plus atteignable (redirection, aucun lien)', () => {
    expect(lire(join(SRC, 'pages/app/SmsConsent.tsx'))).toMatch(/export default function SmsConsentHorsV1\(\) \{\s*return <Navigate to="\/app\/notifications" replace \/>;/);
    for (const f of fichiers(SRC)) {
      if (rel(f) === 'App.tsx' || HORS_V1.has(rel(f))) continue;
      expect(lire(f), rel(f)).not.toMatch(/to="\/app\/sms-consent"/);
    }
  });
});

describe('périmètre V1 (Web) — liens internes', () => {
  it('chaque lien interne mène à une route déclarée (exceptions fermées)', () => {
    const re = /(?:\bto=\{?|\bhref:\s*|\bto:\s*|\bhref=\{?|navigate\(|viewAllHref=\{?)\s*(['"`])(\/[^'"`\s]*)\1/g;
    const morts: string[] = [];
    for (const f of fichiers(SRC)) {
      for (const m of lire(f).matchAll(re)) {
        const lien = m[2].split(/[?#]/)[0].replace(/\$\{[^}]*\}/g, 'x');
        if (lien === '/' || /^\/(api|assets|images|favicon)/.test(lien)) continue;
        // Segment final entièrement calculé (`/${id}/${module.href}`) : vérifié module par module plus bas.
        if (/\/\$\{[^}]*\}\/\$\{[^}]*\}$/.test(m[2])) continue;
        if (!motifs.some((r) => r.test(lien))) morts.push(`${rel(f)} → ${lien}`);
      }
    }
    const inattendus = [...new Set(morts)].filter((l) => !LIENS_A_ARBITRER.has(l));
    expect(inattendus).toEqual([]);
  });

  it('fiche parcelle et tableau de bord producteur : plus de modules ni d’indicateurs V3', () => {
    expect(lire(join(SRC, 'pages/app/PlotDetail.tsx'))).not.toMatch(/\/(recommendations|rotation|plan|precision-report|zones|sensors|satellite)`/);
    const modules = [...lire(join(SRC, 'pages/farmer/Plots/Detail.tsx')).matchAll(/\{ href: '([\w-]+)'/g)].map((m) => m[1]);
    expect(modules).toEqual(['soil']);
    for (const href of modules) expect(motifs.some((r) => r.test(`/farmer/plots/x/${href}`)), href).toBe(true);
    expect(lire(join(SRC, 'pages/farmer/index.tsx'))).not.toMatch(/\balertApi\b|\blotApi\b|'RAS'/);
  });
});
