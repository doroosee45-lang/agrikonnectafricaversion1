import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  corpsImportMembres,
  EXEMPLE_CSV_IMPORT,
  MAX_LIGNES_IMPORT,
  TAILLE_MAX_CSV,
  verifierCsvImport,
} from '../src/lib/importMembres.ts';

/**
 * Audit M-H1 — l'écran Mobile envoyait `{ members: [...] }` à
 * `POST /cooperatives/:id/members/import`, dont le schéma serveur exige
 * `{ csv, dryRun }` → 422 systématique. Contrat vérifié ici contre la source du
 * backend elle-même (pas une copie).
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

describe('M-H1 — import CSV de membres : contrat serveur exact', () => {
  it('le corps envoyé est { csv, dryRun } — jamais `members`', () => {
    const corps = corpsImportMembres(`  ${EXEMPLE_CSV_IMPORT}\n\n`, true);
    assert.deepEqual(Object.keys(corps).sort(), ['csv', 'dryRun']);
    assert.equal(corps.csv, EXEMPLE_CSV_IMPORT);
    assert.equal(corps.dryRun, true);
    assert.equal(corpsImportMembres(EXEMPLE_CSV_IMPORT, false).dryRun, false);
    assert.ok(!('members' in corps));
  });

  it('le schéma backend attend bien csv (5 à 100 000 caractères) + dryRun', () => {
    const schema = lire('../../../backend/src/modules/cooperatives/cooperatives.schema.js');
    const bloc = schema.slice(schema.indexOf('importMembersSchema'));
    assert.match(bloc, /csv:\s*z\.string\(\)\.min\(5[,)][^\n]*\.max\(100_?000\)/);
    assert.match(bloc, /dryRun:/);
    assert.equal(TAILLE_MAX_CSV, 100_000);
  });

  it('l’exemple affiché est un CSV valide (en-tête email + 2 lignes)', () => {
    assert.equal(verifierCsvImport(EXEMPLE_CSV_IMPORT), null);
    assert.equal(EXEMPLE_CSV_IMPORT.split('\n')[0], 'email,consentscopes');
  });

  it('verifierCsvImport applique les règles serveur avant envoi', () => {
    assert.equal(verifierCsvImport('   '), 'vide');
    assert.equal(verifierCsvImport('nom,prenom\nA,B'), 'entete');
    assert.equal(verifierCsvImport('email'), 'aucuneLigne');
    assert.equal(verifierCsvImport('phone;consentscopes\n+243810000000;profile'), null);
    assert.equal(verifierCsvImport('EMAIL\na@example.com'), null);
    const lignes = Array.from({ length: MAX_LIGNES_IMPORT + 1 }, (_, i) => `p${i}@example.com`);
    assert.equal(verifierCsvImport(['email', ...lignes].join('\n')), 'tropDeLignes');
    assert.equal(verifierCsvImport(['email', ...lignes.slice(0, MAX_LIGNES_IMPORT)].join('\n')), null);
    assert.equal(verifierCsvImport(`email\n${'a'.repeat(TAILLE_MAX_CSV)}`), 'tropLong');
  });

  it('l’écran et l’endpoint Mobile utilisent le contrat (pas de `members`), dryRun puis émission', () => {
    const ecran = lire('../src/app/organization/member-import.tsx');
    assert.match(ecran, /corpsImportMembres\(csv, dryRun\)/);
    assert.match(ecran, /importer\.mutate\(true\)/);
    assert.match(ecran, /importer\.mutate\(false\)/);
    assert.doesNotMatch(ecran, /members\s*:/);
    const endpoints = lire('../src/services/api/endpoints.ts');
    assert.match(endpoints, /importMembers: \(id: string, payload: \{ csv: string; dryRun: boolean \}\)/);
  });

  it('le type de réponse est { summary, results } à l’identique sur Web et Mobile', () => {
    const extraire = (src: string) => src.slice(src.indexOf('export interface ImportMembresResume'), src.indexOf('export interface ApiEnvelope'));
    const mobile = extraire(lire('../src/services/api/types.ts'));
    const web = extraire(lire('../../web/src/services/types.ts'));
    assert.ok(mobile.includes('summary: ImportMembresResume') && mobile.includes('results: ImportMembresLigne[]'));
    assert.equal(mobile, web);
  });
});
