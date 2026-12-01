import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startHarness } from './support/harness.mjs';

/**
 * D2 (création partielle), D3 (réutilisation explicite), D4 (sans relation
 * préalable), TX-3 §7.4 (ajout et retrait concurrents) — stabilisation V1.
 *
 * Environnement : PostgreSQL 18.4 embarqué isolé, faux GoTrue, instance A (ce
 * processus) et instance B (processus Node séparé, son propre pool Prisma) sur
 * la MÊME base. Pas de PgBouncer. Rien n'est VALIDÉ.
 */

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let h;
let instanceB;
const PASSWORD = 'MotDePasse!2026';
const comptes = {};

const compte = async (cle, countryCode = 'CD') => {
  const email = `${cle}-grp@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', { body: { accountType: 'FARMER', firstName: `${cle}x`, lastName: 'Groupe', email, password: PASSWORD, countryCode, locale: 'fr' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await h.prisma.profile.update({ where: { id: r.body.data.user.id }, data: { emailVerifiedAt: new Date() } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  comptes[cle] = { id: r.body.data.user.id, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken };
};
const org = (cle) => comptes[cle].organizationId;
const surA = (cle, method, route, body) => h.request(method, route, { token: comptes[cle].token, ...(body ? { body } : {}) });
const surB = async (cle, method, route, body) => {
  const r = await fetch(`${instanceB.base}${route}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${comptes[cle].token}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const creer = (cle, name, membres, extra = {}, sur = surA) => sur(cle, 'POST', '/messaging/groups', { name, participantOrgIds: membres, ...extra });
const groupe = (id) => h.prisma.conversation.findUnique({ where: { id } });

const lancerInstanceB = () => new Promise((resolve, reject) => {
  const code = "const { createApp } = await import('./src/app.js'); const s = createApp().listen(0, '127.0.0.1', () => console.log('PORT=' + s.address().port));";
  const enfant = spawn(process.execPath, ['--input-type=module', '-e', code], { cwd: backendRoot, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let tampon = '';
  const delai = setTimeout(() => reject(new Error(`instance B non démarrée : ${tampon.slice(-300)}`)), 120_000);
  enfant.stdout.on('data', (d) => { tampon += d; const m = tampon.match(/PORT=(\d+)/); if (m) { clearTimeout(delai); resolve({ enfant, base: `http://127.0.0.1:${m[1]}/api/v1` }); } });
  enfant.stderr.on('data', (d) => { tampon += d; });
});

before(async () => {
  h = await startHarness();
  for (const cle of ['ana', 'bob', 'cid', 'dan', 'eve', 'fil', 'gus', 'hal', 'ivo', 'jo']) await compte(cle);
  await compte('sen', 'SN');
  await h.prisma.membership.updateMany({ where: { userId: comptes.jo.id }, data: { roles: [] } }); // aucun droit messages.write
  instanceB = await lancerInstanceB();
}, { timeout: 300_000 });

after(async () => {
  instanceB?.enfant?.kill();
  await h?.stop?.();
});

// ═══ D2 : création partielle ═══════════════════════════════════════════════

test('D2-a — tous valides : création complète, aucun rejet', async () => {
  const r = await creer('ana', 'D2 complet', [org('bob'), org('cid')]);
  assert.equal(r.status, 201);
  assert.equal(r.body.data.partial, false);
  assert.deepEqual(r.body.data.rejectedParticipantOrgIds, []);
  assert.deepEqual([...(await groupe(r.body.data.id)).participantOrgIds].sort(), [org('ana'), org('bob'), org('cid')].sort());
});

test('D2-b — invalides mêlés (inconnu, supprimé, autre pays, doublons, espaces) : groupe partiel, rejetés listés SANS motif, réponse = base', async (t) => {
  const supprimee = await h.prisma.organization.create({ data: { id: `org-sup-${Date.now()}`, type: 'INDIVIDUAL', name: 'Supprimée', countryCode: 'CD', deletedAt: new Date() } });
  const inconnu = 'org-inconnue-000000000';
  const demande = [org('bob'), ` ${org('cid')} `, org('bob'), inconnu, supprimee.id, org('sen'), inconnu];
  const r = await creer('ana', 'D2 partiel', demande);
  const g = await groupe(r.body.data?.id ?? '');
  const brut = JSON.stringify(r.body);
  t.diagnostic(`D2-b : ${r.status} « ${r.body.message} » ; partiel=${r.body.data?.partial} ; rejetés ${JSON.stringify(r.body.data?.rejectedParticipantOrgIds)} ; membres enregistrés ${g?.participantOrgIds.length}`);
  assert.equal(r.status, 201);
  assert.equal(r.body.data.partial, true);
  assert.deepEqual([...r.body.data.rejectedParticipantOrgIds].sort(), [inconnu, supprimee.id, org('sen')].sort(), 'chaque rejet une fois, identifiants envoyés par le client');
  assert.deepEqual([...g.participantOrgIds].sort(), [org('ana'), org('bob'), org('cid')].sort(), 'aucun rejeté dans le groupe');
  assert.deepEqual([...r.body.data.participantOrgIds].sort(), [...g.participantOrgIds].sort(), 'réponse cohérente avec la base');
  // Recherche des VRAIES fuites (nom, pays, statut de suppression, motif) sans heurter les
  // identifiants ULID aléatoires de la réponse (avant : /SN/i pouvait correspondre à un ULID).
  const fuite = brut.match(/Supprimée|"SN"|"countryCode"|"deletedAt"|"deleted_at"|inexistant|introuvable|autre pays|supprimé/i);
  assert.equal(fuite, null, `aucun motif ni donnée sur les rejetés (trouvé : ${fuite?.[0]})`);
  assert.deepEqual(Object.keys(r.body.data).filter((k) => /reason|motif|cause|status.*rejet|rejet.*(motif|raison)/i.test(k)), [], 'aucun champ de motif');
});

test('D2-c — aucun participant valide (ou seulement soi-même) : AUCUN groupe, refus', async () => {
  const avant = await h.prisma.conversation.count({ where: { subjectType: 'GROUP' } });
  const r1 = await creer('ana', 'D2 vide', ['org-inconnue-000000001', org('sen')]);
  const r2 = await creer('ana', 'D2 seul', [org('ana')]);
  const apres = await h.prisma.conversation.count({ where: { subjectType: 'GROUP' } });
  assert.equal(r1.status, 403);
  assert.equal(r2.status, 403, 'un groupe réduit au créateur est inutilisable');
  assert.equal(apres, avant);
  assert.equal(JSON.stringify(r1.body).match(/"SN"|"countryCode"|inexistant|autre pays/i), null);
});

test('D2-d — liste malformée : refus de validation, rien créé', async () => {
  const avant = await h.prisma.conversation.count({ where: { subjectType: 'GROUP' } });
  for (const corps of [{ name: 'M1', participantOrgIds: 'pas-une-liste' }, { name: 'M2', participantOrgIds: [] }, { name: 'M3', participantOrgIds: [123] }, { name: 'M4' }]) {
    // eslint-disable-next-line no-await-in-loop
    const r = await surA('ana', 'POST', '/messaging/groups', corps);
    assert.equal(r.status, 422, JSON.stringify(corps));
  }
  assert.equal(await h.prisma.conversation.count({ where: { subjectType: 'GROUP' } }), avant);
});

// ═══ D3 : réutilisation explicite ══════════════════════════════════════════

test('D3-a — création 201 reused:false ; identique 200 reused:true (ordre, doublons, description différente)', async () => {
  const c = await creer('ana', 'D3 base', [org('bob'), org('cid')], { description: 'v1' });
  const memes = await creer('ana', 'D3 base', [org('cid'), org('bob'), org('bob')], { description: 'autre description' });
  assert.equal(c.status, 201);
  assert.equal(c.body.data.reused, false);
  assert.equal(memes.status, 200);
  assert.equal(memes.body.data.reused, true);
  assert.equal(memes.body.data.id, c.body.data.id);
});

test('D3-b — casse, espaces internes, autre administrateur : nouveaux groupes (201 reused:false)', async () => {
  const base = await creer('ana', 'D3 Kivu', [org('bob')]);
  for (const [cle, nom, membres] of [['ana', 'd3 kivu', [org('bob')]], ['ana', 'D3  Kivu', [org('bob')]], ['bob', 'D3 Kivu', [org('ana')]]]) {
    // eslint-disable-next-line no-await-in-loop
    const r = await creer(cle, nom, membres);
    assert.equal(r.status, 201, nom);
    assert.equal(r.body.data.reused, false, nom);
    assert.notEqual(r.body.data.id, base.body.data.id, nom);
  }
});

test('D3-c — 20 demandes simultanées (10 sur A, 10 sur B, ordres différents) : 1 seule création, 19 réutilisations', async (t) => {
  const listes = [[org('bob'), org('cid')], [org('cid'), org('bob')]];
  const reps = await Promise.all([
    ...Array.from({ length: 10 }, (_, i) => creer('ana', 'D3 multi', listes[i % 2])),
    ...Array.from({ length: 10 }, (_, i) => creer('ana', 'D3 multi', listes[i % 2], {}, surB)),
  ]);
  const groupes = await h.prisma.conversation.count({ where: { subjectId: 'GRP:D3 multi' } });
  const ok = reps.filter((r) => [200, 201].includes(r.status));
  t.diagnostic(`D3-c : statuts ${JSON.stringify(reps.map((r) => r.status))} ; créés ${ok.filter((r) => r.body.data.reused === false).length} ; réutilisés ${ok.filter((r) => r.body.data.reused === true).length} ; groupes ${groupes}`);
  assert.equal(groupes, 1);
  assert.ok(reps.every((r) => [200, 201, 503].includes(r.status)));
  assert.equal(ok.filter((r) => r.status === 201 && r.body.data.reused === false).length, 1, 'une seule création');
  assert.ok(ok.filter((r) => r.status === 201).every((r) => r.body.data.reused === false));
  assert.ok(ok.filter((r) => r.status === 200).every((r) => r.body.data.reused === true));
  assert.equal(new Set(ok.map((r) => r.body.data.id)).size, 1);
});

// ═══ D4 : sans relation préalable, mais règles conservées ═════════════════

test('D4 — sans relation préalable : autorisé ; sans droit messages.write : refusé ; l’appartenance au groupe n’ouvre pas les ressources privées', async (t) => {
  const r = await creer('dan', 'D4 libre', [org('eve')]);
  const sansDroit = await creer('jo', 'D4 interdit', [org('eve')]);
  const ferme = await h.request('POST', '/farms', { token: comptes.dan.token, headers: { 'Idempotency-Key': `d4-${Date.now()}` }, body: { name: 'Ferme privée de dan', countryCode: 'CD', totalAreaHa: 2 } });
  const idFerme = ferme.body?.data?.farm?.id;
  const lectureParMembre = await surA('eve', 'GET', `/farms/${idFerme}`);
  const listeParMembre = await surA('eve', 'GET', '/farms');
  const visible = (listeParMembre.body?.data?.items ?? listeParMembre.body?.data ?? []).some?.((f) => f.id === idFerme);
  t.diagnostic(`D4 : création sans relation ${r.status} ; sans droit ${sansDroit.status} ; ferme de dan ${ferme.status} ; lecture par un membre du groupe ${lectureParMembre.status} ; visible dans sa liste=${visible}`);
  assert.equal(r.status, 201);
  assert.equal(sansDroit.status, 403);
  assert.equal(ferme.status, 201, JSON.stringify(ferme.body));
  assert.ok(idFerme, 'identifiant de la ferme créée');
  assert.ok([403, 404].includes(lectureParMembre.status), 'aucun accès aux ressources privées');
  assert.equal(visible, false);
});

// ═══ TX-3 §7.4 : ajout et retrait concurrents ═════════════════════════════

test('TX3-M1 — 6 ajouts simultanés de membres DIFFÉRENTS (3 sur A, 3 sur B) : aucun ajout perdu', async (t) => {
  const g = await creer('ana', 'M1 ajouts', [org('bob')]);
  const id = g.body.data.id;
  const nouveaux = ['cid', 'dan', 'eve', 'fil', 'gus', 'hal'];
  const reps = await Promise.all(nouveaux.map((cle, i) => (i % 2 ? surB : surA)('ana', 'POST', `/messaging/conversations/${id}/members`, { organizationId: org(cle) })));
  const final = await groupe(id);
  const manquants = nouveaux.filter((cle) => !final.participantOrgIds.includes(org(cle)));
  t.diagnostic(`TX3-M1 : statuts ${JSON.stringify(reps.map((r) => r.status))} ; membres finaux ${final.participantOrgIds.length} (attendu 8) ; ajouts perdus ${manquants.length}`);
  assert.ok(reps.every((r) => [200, 503].includes(r.status)));
  const reussis = nouveaux.filter((_, i) => reps[i].status === 200);
  for (const cle of reussis) assert.ok(final.participantOrgIds.includes(org(cle)), `${cle} confirmé mais absent`);
  assert.equal(new Set(final.participantOrgIds).size, final.participantOrgIds.length, 'aucun doublon');
});

test('TX3-M2 — ajouts et retraits simultanés (A et B) : état final = opérations confirmées', async (t) => {
  const g = await creer('ana', 'M2 mixte', [org('bob'), org('cid'), org('dan')]);
  const id = g.body.data.id;
  const ops = [
    ['DELETE', org('bob'), surA], ['POST', org('eve'), surB], ['DELETE', org('cid'), surB], ['POST', org('fil'), surA],
  ];
  const reps = await Promise.all(ops.map(([m, o, sur]) => (m === 'POST' ? sur('ana', 'POST', `/messaging/conversations/${id}/members`, { organizationId: o }) : sur('ana', 'DELETE', `/messaging/conversations/${id}/members/${o}`))));
  const final = (await groupe(id)).participantOrgIds;
  const attendu = new Set([org('ana'), org('bob'), org('cid'), org('dan')]);
  ops.forEach(([m, o], i) => { if (reps[i].status === 200) { if (m === 'POST') attendu.add(o); else attendu.delete(o); } });
  t.diagnostic(`TX3-M2 : statuts ${JSON.stringify(reps.map((r) => r.status))} ; final ${final.length} ; attendu ${attendu.size}`);
  assert.deepEqual([...final].sort(), [...attendu].sort(), 'aucune opération confirmée perdue');
});

test('TX3-M3 — création identique pendant des ajouts concurrents : jamais un groupe réutilisé dont les membres diffèrent de la demande au moment de la réponse', async (t) => {
  const g = await creer('ana', 'M3 course', [org('bob')]);
  const id = g.body.data.id;
  const reps = await Promise.all([
    surA('ana', 'POST', `/messaging/conversations/${id}/members`, { organizationId: org('cid') }),
    creer('ana', 'M3 course', [org('bob')], {}, surB),
    creer('ana', 'M3 course', [org('bob')]),
  ]);
  const ajout = reps[0];
  const creations = reps.slice(1);
  const finalId = (await groupe(id)).participantOrgIds;
  t.diagnostic(`TX3-M3 : ajout ${ajout.status} ; créations ${JSON.stringify(creations.map((r) => `${r.status}:${r.body?.data?.reused}:${r.body?.data?.participantOrgIds?.length}`))} ; membres du groupe initial ${finalId.length}`);
  for (const r of creations.filter((x) => [200, 201].includes(x.status))) {
    assert.deepEqual([...r.body.data.participantOrgIds].sort(), [org('ana'), org('bob')].sort(), 'le groupe renvoyé a exactement les membres demandés');
  }
});

test('TX3-M4 — ajout d’un membre déjà présent : aucun message système répété, aucun doublon', async () => {
  const g = await creer('ana', 'M4 rejeu', [org('bob')]);
  const id = g.body.data.id;
  await surA('ana', 'POST', `/messaging/conversations/${id}/members`, { organizationId: org('cid') });
  const avant = await h.prisma.message.count({ where: { conversationId: id } });
  const r = await surA('ana', 'POST', `/messaging/conversations/${id}/members`, { organizationId: org('cid') });
  const apres = await h.prisma.message.count({ where: { conversationId: id } });
  assert.equal(r.status, 200);
  assert.equal(apres, avant, 'pas de second « a rejoint le groupe »');
  assert.equal((await groupe(id)).participantOrgIds.filter((o) => o === org('cid')).length, 1);
});

test('TX3-M5 — interruption : instance B tuée pendant qu’elle attend le verrou du groupe → rien de partiel, verrou libéré', async (t) => {
  const { cleVerrouGroupe } = await import('../../src/modules/messaging/messaging.service.js');
  let pris;
  const prisLe = new Promise((r) => { pris = r; });
  const fin = h.prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${cleVerrouGroupe(org('ivo'), 'GRP:M5 coupure')}, 0))`;
    pris();
    await new Promise((r) => setTimeout(r, 1500));
  }, { timeout: 10_000 });
  await prisLe;
  const enVol = creer('ivo', 'M5 coupure', [org('bob')], {}, surB).catch((e) => ({ status: 'coupé', message: e.message }));
  await new Promise((r) => setTimeout(r, 300));
  instanceB.enfant.kill('SIGKILL');
  const issue = await enVol;
  await fin;
  await new Promise((r) => setTimeout(r, 500));
  const attentes = (await h.prisma.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND wait_event = 'advisory'`)[0].n;
  const groupes = await h.prisma.conversation.count({ where: { subjectId: 'GRP:M5 coupure' } });
  const reprise = await creer('ivo', 'M5 coupure', [org('bob')]);
  t.diagnostic(`TX3-M5 : requête en vol ${issue.status} ; attentes de verrou après coupure ${attentes} ; groupes avant reprise ${groupes} ; reprise ${reprise.status}`);
  assert.equal(attentes, 0);
  assert.equal(groupes, 0, 'aucune création partielle');
  assert.equal(reprise.status, 201);
  instanceB = await lancerInstanceB(); // pour l'éventuelle suite
});
