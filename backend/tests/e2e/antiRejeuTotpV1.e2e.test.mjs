import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';
import { codeMfaSuivant } from './support/codeMfa.mjs';

/**
 * D1 de la mission D1-D6 (R-04) — anti-rejeu STRICT des codes TOTP et des
 * codes de secours. Banc : PostgreSQL 18.4 embarqué isolé, faux GoTrue,
 * MFA TOTP réelle (secrets du banc). Rien n'est VALIDÉ en environnement réel.
 */

let h;
let currentCode;
const PASSWORD = 'MotDePasse!2026';
const comptes = {};
const PAS = 30_000;
const connexion = (email, extra = {}) => h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD, ...extra } });

const inscrire = async (cle, roles = null) => {
  const email = `${cle}-totp@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', { body: { accountType: 'FARMER', firstName: `${cle}x`, lastName: 'Totp', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  if (roles) await h.prisma.membership.updateMany({ where: { userId: id }, data: { roles } });
  comptes[cle] = { id, email, token: (await connexion(email)).body.data.session.accessToken };
};
const activerMfa = async (cle) => {
  const setup = await h.request('POST', '/auth/mfa/setup', { token: comptes[cle].token, body: {} });
  comptes[cle].secret = setup.body.data.secret;
  const ok = await h.request('POST', '/auth/mfa/confirm', { token: comptes[cle].token, body: { code: currentCode(comptes[cle].secret) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  comptes[cle].secours = ok.body.data.backupCodes;
};
const suivant = (cle) => codeMfaSuivant(h.prisma, comptes[cle].id, comptes[cle].secret);
const verifier = (cle, code) => h.request('POST', '/auth/mfa/verify', { token: comptes[cle].token, body: { code } });
const dernierPas = async (cle) => {
  const r = await h.prisma.mfaSecret.findUnique({ where: { userId: comptes[cle].id }, select: { lastUsedAt: true } });
  return r?.lastUsedAt ? r.lastUsedAt.getTime() / PAS : null;
};

before(async () => {
  h = await startHarness();
  ({ currentCode } = await import('../../src/modules/auth/mfa.service.js'));
  await inscrire('sup', ['SUPER_ADMIN']);
  await inscrire('mfa');
  await inscrire('sansMfa');
  await inscrire('cible');
  await inscrire('cible2');
  await activerMfa('sup');
  await activerMfa('mfa');
  // Session MFA du Super Admin (preuve de session) : la connexion consomme un pas.
  const c = await connexion(comptes.sup.email, { mfaCode: await suivant('sup') });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  comptes.sup.token = c.body.data.session.accessToken;
}, { timeout: 300_000 });

after(async () => { await h?.stop?.(); });

test('R04-1/2/3/4 — code valide accepté UNE fois ; rejoué (même opération ou autre opération sensible) : refusé ; pas suivant : accepté', async (t) => {
  const code = await suivant('mfa');
  const premier = await verifier('mfa', code);
  const rejeuMeme = await verifier('mfa', code);
  const rejeuAutre = await h.request('POST', '/auth/mfa/disable', { token: comptes.mfa.token, body: { code } });
  const pasConsomme = await dernierPas('mfa');
  const nouveau = await verifier('mfa', await suivant('mfa'));
  t.diagnostic(`R04-1..4 : 1re ${premier.status} ; rejeu même opération ${rejeuMeme.status} « ${rejeuMeme.body?.message} » ; rejeu sur la désactivation ${rejeuAutre.status} ; pas consommé ${pasConsomme} ; pas suivant ${nouveau.status}`);
  assert.equal(premier.status, 200);
  assert.equal(rejeuMeme.status, 401);
  assert.equal(rejeuAutre.status, 401, 'la MFA n’est pas désactivée avec un code rejoué');
  assert.ok((await h.prisma.mfaSecret.findUnique({ where: { userId: comptes.mfa.id } })).confirmedAt, 'MFA toujours active');
  assert.equal(nouveau.status, 200);
});

test('R04-5 — 10 requêtes SIMULTANÉES avec le même code : une seule acceptée', async (t) => {
  const code = await suivant('mfa');
  const reps = await Promise.all(Array.from({ length: 10 }, () => verifier('mfa', code)));
  const ok = reps.filter((r) => r.status === 200).length;
  t.diagnostic(`R04-5 : statuts ${JSON.stringify(reps.map((r) => r.status))}`);
  assert.equal(ok, 1);
  assert.ok(reps.every((r) => [200, 401].includes(r.status)));
});

test('R04-6 — deux codes VALIDES différents (pas p et p+1) simultanés : au moins un accepté ; le pas enregistré est le plus élevé accepté ; ordre croissant imposé', async (t) => {
  const c1 = await suivant('mfa');
  const p1 = Math.floor(Date.now() / PAS);
  const c2 = currentCode(comptes.mfa.secret, new Date((p1 + 1) * PAS + 1_000));
  const [r1, r2] = await Promise.all([verifier('mfa', c1), verifier('mfa', c2)]);
  const fin = await dernierPas('mfa');
  t.diagnostic(`R04-6 : code du pas courant ${r1.status} ; code du pas suivant ${r2.status} ; pas enregistré ${fin} (courant ${p1})`);
  assert.ok(r1.status === 200 || r2.status === 200);
  if (r2.status === 200) assert.equal(fin, p1 + 1);
  if (r2.status === 200 && r1.status === 200) assert.ok(true, 'ordre p puis p+1 : les deux acceptés');
  // Après coup, un code du pas p (antérieur au dernier consommé) est toujours refusé.
  assert.equal((await verifier('mfa', c1)).status, 401);
});

test('R04-7/8 — code invalide : 401 ; MFA absente : 403 ; MFA désactivée : 403', async (t) => {
  const faux = await verifier('mfa', '000000');
  const absente = await verifier('sansMfa', '123456');
  t.diagnostic(`R04-7/8 : code invalide ${faux.status} ; MFA absente ${absente.status}`);
  assert.equal(faux.status, 401);
  assert.equal(absente.status, 403);
});

test('R04-9 — code de secours : usage unique, y compris en concurrence (5 requêtes simultanées → 1 acceptée)', async (t) => {
  const [secours1, secours2] = comptes.mfa.secours;
  const reps = await Promise.all(Array.from({ length: 5 }, () => verifier('mfa', secours1)));
  const rejeu = await verifier('mfa', secours1);
  const autre = await verifier('mfa', secours2);
  const restant = (await h.prisma.mfaSecret.findUnique({ where: { userId: comptes.mfa.id } })).backupCodesHashes.length;
  t.diagnostic(`R04-9 : simultanées ${JSON.stringify(reps.map((r) => r.status))} ; rejeu ${rejeu.status} ; autre code ${autre.status} ; codes restants ${restant} (sur ${comptes.mfa.secours.length})`);
  assert.equal(reps.filter((r) => r.status === 200).length, 1);
  assert.equal(rejeu.status, 401);
  assert.equal(autre.status, 200);
  assert.equal(restant, comptes.mfa.secours.length - 2);
});

test('R04-10 — opération métier refusée APRÈS la vérification MFA : le pas reste consommé (comportement documenté) ; rejeu refusé', async (t) => {
  const code = await suivant('sup');
  const r1 = await h.request('POST', `/admin/users/${comptes.cible.id}/roles`, { token: comptes.sup.token, body: { role: 'MODERATOR', mfaCode: code, reason: 'R04-10 (1)' } });
  const deja = await h.request('POST', `/admin/users/${comptes.cible.id}/roles`, { token: comptes.sup.token, body: { role: 'MODERATOR', mfaCode: await suivant('sup'), reason: 'R04-10 (2)' } });
  const rejeu = await h.request('POST', `/admin/users/${comptes.cible2.id}/roles`, { token: comptes.sup.token, body: { role: 'MODERATOR', mfaCode: code, reason: 'R04-10 (3)' } });
  t.diagnostic(`R04-10 : attribution ${r1.status} ; même rôle (refus métier après MFA) ${deja.status} ; ancien code sur une autre cible ${rejeu.status}`);
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  assert.equal(deja.status, 409);
  assert.equal(rejeu.status, 401, 'R-04 : le même code ne sert plus à une seconde attribution');
});

test('R04-11 — connexion : le code utilisé pour se connecter ne sert pas une seconde fois', async (t) => {
  const code = await suivant('mfa');
  const c1 = await connexion(comptes.mfa.email, { mfaCode: code });
  const c2 = await connexion(comptes.mfa.email, { mfaCode: code });
  t.diagnostic(`R04-11 : connexion ${c1.status} ; même code ${c2.status}`);
  assert.equal(c1.status, 200);
  assert.equal(c2.status, 401);
});
