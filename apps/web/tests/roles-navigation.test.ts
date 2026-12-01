import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ECRAN_ATTENTE, ECRAN_SUR, getProfileRoute, getUserInitialRoute } from '../src/lib/redirects';
import { ESPACES, resolveEspace } from '../src/lib/space-nav';

/**
 * Rôles ↔ espaces ↔ barres latérales (Web) : toute destination citée par la
 * navigation des espaces mène à une route déclarée dans App.tsx.
 * (Logique et routes — le rendu visuel est vérifié à part.)
 */
const SRC = join(__dirname, '..', 'src');
const app = readFileSync(join(SRC, 'App.tsx'), 'utf8');
const motifs = [...app.matchAll(/path="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((r) => r !== '*')
  .map((r) => new RegExp('^' + (r === '/' ? '/' : r.replace(/\/$/, '').replace(/:[^/]+/g, '[^/]+')) + '$'));
const existe = (url: string) => {
  const chemin = url.split('?')[0].split('#')[0];
  return motifs.some((m) => m.test(chemin === '' ? '/' : chemin));
};

const ROLES = [
  'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'FARMER', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'AGRONOMIST', 'INVESTOR', 'LAB_PARTNER', 'API_CLIENT',
  'PUBLIC_USER', 'VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN',
  'LIBRARIAN', 'ACADEMIA_ADMIN',
];
const utilisateur = (role: string) => ({
  status: 'ACTIVE', email: 'x@example.org', emailVerified: true, firstName: 'A', lastName: 'B',
  organizations: [{ id: 'o1', roles: [role] }],
});

/** Fichiers des ESPACES (hors site public, en cours de refonte par ailleurs). */
const ESPACES_FICHIERS = ['pages/admin', 'pages/app', 'pages/farmer', 'pages/organization', 'components/layout/AppLayout.tsx', 'lib/space-nav.ts', 'lib/redirects.ts'];
const lister = (chemin: string): string[] => {
  const p = join(SRC, chemin);
  if (statSync(p).isFile()) return [p];
  return readdirSync(p).flatMap((f) => lister(join(chemin, f))).filter((f) => /\.tsx?$/.test(f));
};

describe('espaces Web — aucun lien mort', () => {
  it('tous les liens internes des espaces (to, href, viewAllHref, ctaTo, navigate) ont une route', () => {
    const motif = /(?:\bto|href|ctaTo|viewAllHref)\s*[:=]\s*\{?\s*['"`](\/[^'"`$]*)['"`]|navigate\(\s*['"`](\/[^'"`$]*)['"`]/g;
    const morts: string[] = [];
    for (const f of ESPACES_FICHIERS.flatMap(lister)) {
      readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
        for (const m of ligne.matchAll(motif)) {
          const u = m[1] ?? m[2];
          if (u === '/' || u.startsWith('/api')) continue;
          // Préfixe complété dynamiquement (ex. '/app/messages/' + id) : on teste avec un segment.
          const cible = u.endsWith('/') ? `${u}x` : u;
          if (!existe(cible)) morts.push(`${relative(SRC, f)}:${i + 1} ${u}`);
        }
      });
    }
    expect(morts).toEqual([]);
  });

  it('chaque entrée de barre latérale a une route et reste dans son espace', () => {
    for (const espace of ESPACES) {
      for (const groupe of espace.groupes) {
        for (const item of groupe.items) {
          for (const lien of [item, ...(item.children ?? [])]) {
            expect(existe(lien.to), `${espace.id} → ${lien.to}`).toBe(true);
          }
        }
      }
    }
    expect(resolveEspace('/app')?.id).toBe('app');
    expect(resolveEspace('/farmer/plots')?.id).toBe('farmer');
    expect(resolveEspace('/organization/members', 'cooperative')?.id).toBe('cooperative');
    expect(resolveEspace('/organization/members', 'company')?.id).toBe('company');
    expect(resolveEspace('/notifications', 'organization')?.id).toBe('organization');
    expect(resolveEspace('/app/profile', 'company')?.id).toBe('company');
    expect(resolveEspace('/admin/users', 'super-admin')?.id).toBe('super-admin');
  });

  it('Messages et Appels sont présents dans les huit espaces V1', () => {
    const espacesCommunication = ['admin', 'super-admin', 'support', 'farmer', 'cooperative', 'cooperative-member', 'company', 'agronomist'];
    for (const id of espacesCommunication) {
      const espace = ESPACES.find((item) => item.id === id)!;
      const routes = espace.groupes.flatMap((groupe) => groupe.items.flatMap((item) => [item.to, ...(item.children ?? []).map((child) => child.to)]));
      expect(routes, `${id}: Messages`).toContain('/app/messages');
      expect(routes, `${id}: Appels`).toContain('/app/calls');
    }
  });

  it('la route Web Appels ouvre directement l’onglet Appels', () => {
    expect(app).toContain('<Route path="/app/calls" element={<AppMessages initialTab="CALLS" />} />');
  });

  it('espace membre : tableau de bord et profil sont deux entrées distinctes', () => {
    const app = ESPACES.find((e) => e.id === 'app')!;
    const routes = app.groupes.flatMap((g) => g.items.map((i) => i.to));
    expect(routes.slice(0, 2)).toEqual(['/app', '/app/profile']);
  });
});

describe('espaces Web — traductions', () => {
  it('chaque clé de traduction ui.* des espaces existe dans le dictionnaire (fr et en)', () => {
    const fr = readFileSync(join(SRC, 'i18n', 'ui.fr.ts'), 'utf8');
    const en = readFileSync(join(SRC, 'i18n', 'ui.en.ts'), 'utf8');
    const manquantes: string[] = [];
    for (const f of ESPACES_FICHIERS.flatMap(lister)) {
      for (const m of readFileSync(f, 'utf8').matchAll(/t\('ui\.([A-Za-z0-9_]+)'/g)) {
        const cle = new RegExp(`^  ${m[1]}:`, 'm');
        if (!cle.test(fr) || !cle.test(en)) manquantes.push(`${relative(SRC, f)} → ui.${m[1]}`);
      }
    }
    expect([...new Set(manquantes)]).toEqual([]);
  });
});

describe('rôles Web — atterrissage et profil vers des pages existantes', () => {
  for (const role of ROLES) {
    it(role, () => {
      for (const permissions of [['admin.dashboard'], []]) {
        const { route } = getUserInitialRoute({ user: utilisateur(role), permissions });
        expect(existe(route), `${role} → ${route}`).toBe(true);
      }
      const profil = getProfileRoute(utilisateur(role));
      expect(existe(profil), `${role} → profil ${profil}`).toBe(true);
    });
  }
  it('écrans sûrs et espace d’attente existants', () => {
    expect(existe(ECRAN_SUR)).toBe(true);
    expect(existe(ECRAN_ATTENTE)).toBe(true);
  });
});

describe('SuperAdmin — index d’administration', () => {
  it('chaque module proposé sur /admin a une page', () => {
    const admin = readFileSync(join(SRC, 'pages', 'admin', 'Admin.tsx'), 'utf8');
    const modules = [...admin.matchAll(/href: '(\/admin[^']*)'/g)].map((m) => m[1]);
    // 18 modules V1 (la « Conformité » — certifications V3 — a quitté le périmètre).
    expect(modules.length).toBeGreaterThanOrEqual(18);
    expect(modules).not.toContain('/admin/compliance');
    expect(modules.filter((m) => !existe(m))).toEqual([]);
  });
});

describe('espace membre Web — données et actions réelles', () => {
  const lireSrc = (f: string) => readFileSync(join(SRC, f), 'utf8');
  it('/app : tuiles normalisées (objets { value } du Backend) et complétude du compte (/me)', () => {
    const s = lireSrc('pages/app/Dashboard.tsx');
    expect(s).toMatch(/valeurTuile\(tuiles\.totalAreaHa\)/);
    expect(s).toMatch(/useAuthStore\(\(state\) => state\.completeness\)/);
  });
  it('/app : raccourcis Parcelles / Cultures seulement avec le droit de lecture (sinon 403)', () => {
    const s = lireSrc('pages/app/Dashboard.tsx');
    expect(s).toMatch(/peut\('plots\.read'\) \? \{ href: '\/app\/plots' \}/);
    expect(s).toMatch(/peut\('productions\.read'\) \? \{ href: '\/app\/productions' \}/);
  });
  it('/app/verification : « Nouvelle demande » seulement avec verifications.create', () => {
    expect(lireSrc('pages/app/Verification.tsx')).toMatch(/action=\{peutDeposer \?/);
  });
  it('/app/profile : profil professionnel pour les rôles professionnels (dont l’agronome, exigé par la complétude)', async () => {
    const { aProfilProfessionnel } = await import('../src/lib/redirects');
    for (const role of ['AGRONOMIST', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'LAB_PARTNER']) expect(aProfilProfessionnel([role])).toBe(true);
    for (const role of ['INVESTOR', 'PUBLIC_USER', 'FARMER']) expect(aProfilProfessionnel([role])).toBe(false);
    expect(lireSrc('pages/app/Profile.tsx')).toMatch(/professionnel \? \(/);
  });
});
