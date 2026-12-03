import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { lireCorpsErreur } from '../src/lib/corps-erreur.ts';

/**
 * Audit R8 (Lot C, Phase 2 V1) — exports CSV Mobile demandés en
 * `responseType: 'text'` : le corps d'erreur JSON arrive en chaîne et doit être
 * relu pour conserver le message serveur et le `requestId`.
 */
const corpsServeur = JSON.stringify({ success: false, message: 'Export réservé aux administrateurs', requestId: 'req-r8-1' });

describe('R8 — lireCorpsErreur (Mobile)', () => {
  it('relit un corps JSON reçu en chaîne', () => {
    const corps = lireCorpsErreur(corpsServeur);
    assert.equal(corps.message, 'Export réservé aux administrateurs');
    assert.equal(corps.requestId, 'req-r8-1');
  });

  it('accepte les espaces autour du JSON', () => {
    assert.equal(lireCorpsErreur(`\n ${corpsServeur} `).requestId, 'req-r8-1');
  });

  it('garde un objet tel quel', () => {
    const corps = { message: 'm' };
    assert.equal(lireCorpsErreur(corps), corps);
  });

  it('renvoie {} pour un texte non JSON, un JSON invalide, un tableau, un scalaire ou un vide', () => {
    for (const valeur of ['<html>502</html>', '{pas du json', '[1]', [1], 7, null, undefined, '']) {
      assert.deepEqual(lireCorpsErreur(valeur), {});
    }
  });

  it('module identique au Web (une seule règle pour les deux clients)', () => {
    const mobile = readFileSync(new URL('../src/lib/corps-erreur.ts', import.meta.url), 'utf8');
    const web = readFileSync(new URL('../../web/src/lib/corps-erreur.ts', import.meta.url), 'utf8');
    assert.equal(mobile.replace(/\r\n/g, '\n'), web.replace(/\r\n/g, '\n'));
  });

  it('toRequestError du client Mobile passe par lireCorpsErreur', () => {
    const http = readFileSync(new URL('../src/services/api/http.ts', import.meta.url), 'utf8');
    assert.match(http, /import \{ lireCorpsErreur \} from '@\/lib\/corps-erreur';/);
    assert.match(http, /const body = lireCorpsErreur\(response\.data\);/);
    assert.doesNotMatch(http, /const body = \(response\.data \?\? \{\}\) as Record<string, unknown>;/);
  });
});
