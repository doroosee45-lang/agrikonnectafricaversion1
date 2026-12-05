import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { verifierUrlApiDistribuee } from '../app.config.ts';

/**
 * L'URL du Core API des builds distribués vient de l'environnement EAS
 * (tableau de bord Expo) : eas.json ne doit pas l'écraser. En contrepartie,
 * app.config.ts refuse le build si cette valeur n'est pas l'adresse complète.
 */
const eas = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));

describe('Environnement des builds EAS', () => {
  it('eas.json ne fixe pas EXPO_PUBLIC_API_BASE_URL (valeur du tableau de bord EAS)', () => {
    for (const [profil, conf] of Object.entries(eas.build) as Array<[string, { env?: Record<string, string> }]>) {
      assert.equal(conf.env?.EXPO_PUBLIC_API_BASE_URL, undefined, profil);
      assert.equal(conf.env?.GOOGLE_SERVICES_JSON, undefined, profil);
    }
  });

  it('eas.json ne contient que des indicateurs non secrets (true/false)', () => {
    for (const [profil, conf] of Object.entries(eas.build) as Array<[string, { env?: Record<string, string> }]>) {
      for (const [nom, valeur] of Object.entries(conf.env ?? {})) {
        assert.ok(['true', 'false'].includes(valeur), `${profil}.${nom} = ${valeur}`);
      }
    }
  });

  it('build distribué refusé sans URL complète du Core API', () => {
    for (const profil of ['preview', 'production']) {
      const avec = (url?: string) => () => verifierUrlApiDistribuee({ EAS_BUILD_PROFILE: profil, EXPO_PUBLIC_API_BASE_URL: url });
      assert.throws(avec(undefined), /absente/);
      assert.throws(avec('https://onrender.com'), /api\/v1/, 'adresse d’hébergeur nue');
      assert.throws(avec('http://agrikonnect-api.onrender.com/api/v1'), /https/);
      assert.doesNotThrow(avec('https://agrikonnect-api.onrender.com/api/v1'));
      assert.doesNotThrow(avec('https://agrikonnect-api.onrender.com/api/v1/'));
    }
  });

  it('développement local et build development : pas de contrainte', () => {
    assert.doesNotThrow(() => verifierUrlApiDistribuee({ EAS_BUILD_PROFILE: 'development' }));
    assert.doesNotThrow(() => verifierUrlApiDistribuee({}));
  });
});
