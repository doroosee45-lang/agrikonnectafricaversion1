import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESPACES_MOBILE, EQUIVALENTS_WEB, espaceCourant, routesEspace } from '../src/lib/space-nav.ts';
import { can } from '../../../backend/src/shared/permissions.js';

/**
 * PARITÉ DE NAVIGATION Web ↔ Mobile : chaque entrée de la barre latérale Web
 * (apps/web/src/lib/space-nav.ts), espace par espace, est présente dans le menu
 * Mobile du même espace, et mène à un écran Mobile qui existe.
 */
const WEB = fileURLToPath(new URL('../../web/src/lib/space-nav.ts', import.meta.url));
const APP = fileURLToPath(new URL('../src/app/', import.meta.url));

const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
const routes = fichiers(APP)
  .filter((f) => !/_layout\.tsx$/.test(f) && !/\+not-found/.test(f))
  .map((f) => relative(APP, f).split(sep).join('/').replace(/\.tsx?$/, ''))
  .map((r) => r.split('/').filter((s) => !/^\(.*\)$/.test(s)))
  .map((s) => (s[s.length - 1] === 'index' ? s.slice(0, -1) : s));
const existe = (url: string) => {
  const segs = url.split('/').filter(Boolean);
  return routes.some((r) => r.length === segs.length && r.every((s, i) => /^\[.*\]$/.test(s) || s === segs[i]));
};

/** Blocs `id: '<espace>'` successifs du fichier Web. */
function blocsWeb(): Array<[string, string]> {
  const source = readFileSync(WEB, 'utf8').split('export function resolveEspace')[0];
  return source
    .split(/\n\s*\{\s*\n\s*id: '/)
    .slice(1)
    .map((b) => [b.slice(0, b.indexOf("'")), b] as [string, string]);
}
const MOTIF_CTA = /cta: \{[^\n]*?to: '([^']+)'/;
/** Rubriques de la barre latérale Web, DANS L'ORDRE (sans l'action d'en-tête `cta`). */
function liensWeb(): Record<string, string[]> {
  return Object.fromEntries(
    blocsWeb().map(([id, b]) => [id, [...b.replace(MOTIF_CTA, '').matchAll(/to: '([^']+)'/g)].map((m) => m[1])]),
  );
}
/** Action d'en-tête (`cta`) de chaque espace Web. */
function ctaWeb(): Record<string, string | undefined> {
  return Object.fromEntries(blocsWeb().map(([id, b]) => [id, b.match(MOTIF_CTA)?.[1]]));
}

describe('parité de navigation Web ↔ Mobile', () => {
  const web = liensWeb();
  const cockpitsMobiles = new Set(['admin', 'super-admin']);
  const espacesCommunication = [
    ['SUPER_ADMIN', 'super-admin'],
    ['ADMIN', 'admin'],
    ['SUPPORT_AGENT', 'support'],
    ['FARMER', 'farmer'],
    ['COOPERATIVE_ADMIN', 'cooperative'],
    ['COOPERATIVE_MEMBER', 'cooperative-member'],
    ['AGRICULTURAL_COMPANY', 'company'],
    ['AGRONOMIST', 'agronomist'],
  ] as const;

  it('tous les espaces Web existent sur Mobile', () => {
    assert.deepEqual(Object.keys(web).sort(), ESPACES_MOBILE.map((e) => e.id).sort());
  });

  for (const espace of ESPACES_MOBILE) {
    it(`espace « ${espace.id} » : le menu Mobile préserve les destinations attendues`, () => {
      const mobile = new Set(routesEspace(espace));
      if (cockpitsMobiles.has(espace.id)) {
        assert.ok(mobile.has(espace.id === 'admin' ? '/admin/dashboard' : '/super-admin/dashboard'));
        assert.ok(mobile.has('/admin/audit'));
        assert.ok(mobile.has('/notifications'));
        assert.ok(mobile.has('/profil'));
        return;
      }
      const manquantes = (web[espace.id] ?? []).map((r) => EQUIVALENTS_WEB[r] ?? r).filter((r) => !mobile.has(r));
      assert.deepEqual(manquantes, []);
    });
    it(`espace « ${espace.id} » : chaque entrée du menu Mobile mène à un écran existant`, () => {
      assert.deepEqual(routesEspace(espace).filter((r) => !existe(r)), []);
    });
    it(`espace « ${espace.id} » : menu Mobile = barre latérale Web (même ordre, aucune entrée en plus)`, () => {
      if (cockpitsMobiles.has(espace.id)) {
        assert.ok(routesEspace(espace).length < (web[espace.id] ?? []).length);
        return;
      }
      assert.deepEqual(routesEspace(espace), (web[espace.id] ?? []).map((r) => EQUIVALENTS_WEB[r] ?? r));
    });
    it(`espace « ${espace.id} » : même action d'espace que le Web (bouton vert d'en-tête)`, () => {
      const attendu = ctaWeb()[espace.id];
      assert.equal(espace.cta?.route, attendu === undefined ? undefined : EQUIVALENTS_WEB[attendu] ?? attendu);
      if (espace.cta) assert.ok(existe(espace.cta.route), espace.cta.route);
    });
  }

  it('Messages et Appels sont accessibles depuis les huit espaces V1 avec les permissions backend requises', () => {
    for (const [role, espaceId] of espacesCommunication) {
      const espace = ESPACES_MOBILE.find((item) => item.id === espaceId)!;
      const mobile = new Set(routesEspace(espace));
      const webRoutes = web[espaceId] ?? [];
      assert.ok(webRoutes.includes('/app/messages'), `${role}: lien Messages Web absent`);
      assert.ok(webRoutes.includes('/app/calls'), `${role}: lien Appels Web absent`);
      assert.ok(mobile.has('/messages'), `${role}: lien Messages Mobile absent`);
      assert.ok(mobile.has('/calls'), `${role}: lien Appels Mobile absent`);
      for (const permission of ['messages.read', 'messages.write', 'calls.start', 'calls.join']) {
        assert.equal(can([role], permission), true, `${role}: permission ${permission} absente`);
      }
    }
  });

  it('la route Mobile Appels ouvre directement l’historique des appels', () => {
    const source = readFileSync(join(APP, 'calls.tsx'), 'utf8');
    assert.match(source, /MessagesScreen initialTab="CALLS"/);
  });

  it('espace affiché : d’après l’écran courant, sinon d’après le rôle', () => {
    assert.equal(espaceCourant('/admin/users', 'app'), 'admin');
    assert.equal(espaceCourant('/organization/members', 'app'), 'organization');
    assert.equal(espaceCourant('/organization/members', 'cooperative'), 'cooperative');
    assert.equal(espaceCourant('/organization/members', 'company'), 'company');
    assert.equal(espaceCourant('/admin/users', 'super-admin'), 'super-admin');
    assert.equal(espaceCourant('/messages', 'organization'), 'organization');
    assert.equal(espaceCourant('/profil', 'app'), 'app');
  });
});
