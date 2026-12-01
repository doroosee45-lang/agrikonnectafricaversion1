import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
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

/**
 * Fichiers hors V1 conservés. Liste fermée, VIDE depuis la purge V1 (01/12/2026) :
 * consentement SMS, pilotage territorial et certifications ont été retirés.
 */
const HORS_V1 = new Map<string, string>();

/** Liens morts tolérés. Liste fermée, VIDE : la carte est servie sous /public/map. */
const LIENS_A_ARBITRER = new Set<string>();

const app = lire(join(SRC, 'App.tsx'));
const motifs = [...app.matchAll(/path="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((r) => r !== '*')
  .map((r) => new RegExp('^' + r.replace(/\/$/, '').replace(/:[^/]+/g, '[^/]+') + '/?$'));

describe('périmètre V1 (Web) — appels au Core API', () => {
  it('le routeur Backend est bien lu', () => {
    for (const p of ['auth', 'me', 'farms', 'plots', 'productions', 'cooperatives', 'notifications', 'dashboard']) expect(PREFIXES.has(p), p).toBe(true);
    for (const p of ['sms', 'alerts', 'lots', 'certifications', 'insights', 'orders', 'transport']) expect(PREFIXES.has(p), p).toBe(false);
    // Garde-fou de lecture : le client d'API V1 est bien analysé (≈ 130 méthodes après la purge).
    expect(CHEMINS.size).toBeGreaterThan(100);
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
    // Écran et client d'API retirés (alertes SMS reportées en V3) ; anciennes URL redirigées.
    expect(existsSync(join(SRC, 'pages/app/SmsConsent.tsx'))).toBe(false);
    expect(lire(join(SRC, 'services/endpoints.ts'))).not.toMatch(/smsConsentApi|\/sms\/consent/);
    expect(app).toMatch(/path="\/app\/sms-consent" element=\{<Navigate to="\/app\/notifications" replace \/>\}/);
    expect(app).toMatch(/path="\/notifications\/sms-consent" element=\{<Navigate to="\/app\/notifications" replace \/>\}/);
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
