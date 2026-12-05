import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { ROLES_ATTRIBUES_V1, versionsAPropos } from '../src/lib/contenu-public.ts';
import {
  estHttpsUrl,
  lireGeometrie,
  MAX_ANNEAUX_POLYGONE,
  MAX_SOMMETS_ANNEAU,
  problemeGeometrie,
  urlHttps,
  urlsHttps,
} from '../src/lib/validation-client.ts';

/** Audit pré-production Phase 2 (Web & Mobile) — preuves côté Mobile. */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('WM-M7 — À propos Mobile : feuille de route V1 → V10', () => {
  it('10 versions, V1 seule en service, sur les 3 écrans qui la présentent', () => {
    for (const locale of ['fr', 'en']) {
      const versions = versionsAPropos(locale);
      assert.equal(versions.length, 10);
      assert.deepEqual(versions.map((v) => v.tag), ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10']);
      assert.deepEqual(versions.filter((v) => v.disponible).map((v) => v.tag), ['V1']);
    }
    for (const ecran of ['../src/app/a-propos.tsx', '../src/app/public-site/a-propos.tsx', '../src/components/public-site/home/ClosingSections.tsx']) {
      const src = lire(ecran);
      assert.match(src, /versionsAPropos\(locale\)/, ecran);
      assert.doesNotMatch(src, /RELEASE_TRACK/, ecran);
    }
    assert.doesNotMatch(lire('../src/lib/platform.ts'), /export const RELEASE_TRACK/);
  });

  it('rôles attribués en V1 : ADMIN et MODERATOR uniquement', () => {
    assert.deepEqual([...ROLES_ATTRIBUES_V1], ['ADMIN', 'MODERATOR']);
    assert.match(lire('../src/app/a-propos.tsx'), /ROLES_ATTRIBUES_V1\.map/);
  });
});

describe('WM-F6 — validations client alignées sur le serveur', () => {
  it('module byte-identique Web ↔ Mobile', () => {
    assert.equal(lire('../src/lib/validation-client.ts'), lire('../../web/src/lib/validation-client.ts'));
  });

  it('bornes identiques à backend/src/modules/plots/plots.schema.js', () => {
    const schema = lire('../../../backend/src/modules/plots/plots.schema.js');
    assert.match(schema, new RegExp(`MAX_SOMMETS_ANNEAU = ${MAX_SOMMETS_ANNEAU};`));
    assert.match(schema, new RegExp(`MAX_ANNEAUX_POLYGONE = ${MAX_ANNEAUX_POLYGONE};`));
    assert.equal(MAX_SOMMETS_ANNEAU, 2000);
  });

  it('seul https:// est accepté (même règle que backend/src/shared/httpsUrl.js)', () => {
    assert.ok(estHttpsUrl('https://cdn.example.org/logo.png'));
    for (const refus of ['http://example.org', 'javascript:alert(1)', 'data:text/html,<b>x</b>', 'https://user:pass@example.org', 'ftp://example.org', 'example.org', '']) {
      assert.equal(estHttpsUrl(refus), false, refus);
    }
    assert.equal(urlHttps('Logo', '  '), '');
    assert.equal(urlHttps('Logo', ' https://example.org/a.png '), 'https://example.org/a.png');
    assert.throws(() => urlHttps('URL du logo', 'javascript:alert(1)'), /URL du logo : Adresse https:\/\/ attendue/);
    assert.deepEqual(urlsHttps('Documents', ['https://a.org/1.pdf', ' ', 'https://b.org/2.pdf']), ['https://a.org/1.pdf', 'https://b.org/2.pdf']);
    assert.throws(() => urlsHttps('Documents', ['https://a.org/1.pdf', 'http://b.org/2.pdf']), /Documents/);
  });

  it('anneau GeoJSON : 2 000 sommets acceptés, 2 001 refusés ; ≤ 10 anneaux ; fermé', () => {
    const anneau = (n: number) => {
      const points = Array.from({ length: n - 1 }, (_, i) => {
        const a = (2 * Math.PI * i) / (n - 1);
        return [29 + 0.01 * Math.cos(a), -1 + 0.01 * Math.sin(a)];
      });
      return [...points, points[0]];
    };
    assert.equal(problemeGeometrie({ type: 'Polygon', coordinates: [anneau(MAX_SOMMETS_ANNEAU)] }), null);
    assert.match(String(problemeGeometrie({ type: 'Polygon', coordinates: [anneau(MAX_SOMMETS_ANNEAU + 1)] })), /au plus 2000 sommets/);
    assert.match(String(problemeGeometrie({ type: 'Polygon', coordinates: Array.from({ length: 11 }, () => anneau(5)) })), /au plus 10 anneaux/);
    assert.match(String(problemeGeometrie({ type: 'Polygon', coordinates: [[[29, -1], [29.1, -1], [29.1, -1.1], [29, -1.2]]] })), /fermé/);
    assert.match(String(problemeGeometrie({ type: 'Polygon', coordinates: [[[200, -1], [29.1, -1], [29.1, -1.1], [200, -1]]] })), /hors bornes/);
    assert.equal(problemeGeometrie({ type: 'Point', coordinates: [29, -1] }), null);
    assert.match(String(problemeGeometrie({ type: 'LineString', coordinates: [] })), /Point et Polygon/);
    assert.throws(() => lireGeometrie('{pas du json'), /GeoJSON valide/);
  });

  it('les formulaires Web et Mobile passent par ces validations avant envoi', () => {
    const attendus: Array<[string, RegExp]> = [
      ['../src/app/farmer/plots/create.tsx', /geometry: lireGeometrie\(geometry\)/],
      ['../../web/src/pages/farmer/Plots/Create.tsx', /lireGeometrie\(geometry\)/],
      ['../src/app/organization/profile.tsx', /website: urlHttps\('Site Internet', website\)/],
      ['../src/app/organization/create.tsx', /logoUrl: urlHttps\('URL du logo', logoUrl\)/],
      ['../src/app/farmer/profile.tsx', /avatarUrl: urlHttps\(/],
      ['../src/app/professional/profile.tsx', /avatarUrl: urlHttps\(/],
      ['../../web/src/pages/organization/Profile.tsx', /website: urlHttps\('Site Internet', form\.website\)/],
      ['../../web/src/pages/organization/Create.tsx', /logoUrl: urlHttps\('URL du logo', logoUrl\)/],
      ['../../web/src/pages/farmer/Profile.tsx', /avatarUrl: urlHttps\(/],
    ];
    for (const [fichier, motif] of attendus) assert.match(lire(fichier), motif, fichier);
  });
});

describe('WM-F9 — EXPO_PUBLIC_REALTIME_ENABLED (miroir Web / backend)', () => {
  it('la configuration lit le drapeau et le client temps réel ne se connecte pas quand il vaut "false"', () => {
    assert.match(lire('../src/lib/config.ts'), /export const REALTIME_ENABLED = process\.env\.EXPO_PUBLIC_REALTIME_ENABLED\?\.trim\(\) !== 'false';/);
    const realtime = lire('../src/services/realtime.ts');
    const connect = realtime.slice(realtime.indexOf('connect(): void {'));
    assert.ok(connect.indexOf('if (!REALTIME_ENABLED) return;') < connect.indexOf('io(REALTIME_URL'));
  });

  it('preview/production suivent render.yaml (REALTIME_ENABLED, VITE_REALTIME_ENABLED et Mobile alignés — pilote réel : "true")', () => {
    const render = lire('../../../render.yaml');
    const valeur = (cle: string) => new RegExp(`key: ${cle}\\s+value: "(true|false)"`).exec(render)?.[1];
    const api = valeur('REALTIME_ENABLED');
    assert.equal(api, 'true', 'pilote réel : temps réel actif sur l’API');
    assert.equal(valeur('VITE_REALTIME_ENABLED'), api, 'le site suit l’API');
    const eas = JSON.parse(lire('../eas.json'));
    for (const profil of ['preview', 'production']) assert.equal(eas.build[profil].env.EXPO_PUBLIC_REALTIME_ENABLED, api, profil);
    assert.match(lire('../.env.example'), /^EXPO_PUBLIC_REALTIME_ENABLED=/m);
  });
});

describe('M-H2 — build de production complet', () => {
  it('production active push et appels natifs ; plus de apiBaseUrl codée en dur', () => {
    const eas = JSON.parse(lire('../eas.json'));
    assert.equal(eas.build.production.env.EXPO_PUBLIC_PUSH, 'true');
    assert.equal(eas.build.production.env.EXPO_PUBLIC_NATIVE_CALLS, 'true');
    const app = JSON.parse(lire('../app.json'));
    assert.equal(app.expo.extra?.apiBaseUrl, undefined);
    const proprietes = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-build-properties');
    assert.deepEqual(proprietes?.[1]?.android?.buildArchs, ['armeabi-v7a', 'arm64-v8a']);
    assert.equal(proprietes?.[1]?.android?.minSdkVersion, 24);
  });

  it('WM-M3 — l’export CSV passe par le client authentifié (plus de Linking vers une URL nue)', () => {
    const ecran = lire('../src/app/admin/reports.tsx');
    assert.match(ecran, /adminApi\.exportFarmsCsv\(\)/);
    assert.doesNotMatch(ecran, /Linking/);
    assert.ok(existsSync(new URL('../src/services/exportFichier.ts', import.meta.url)));
  });
});
