import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';

/**
 * S2 — tests DÉTERMINISTES du curseur transactionnel `xid8` (prototype du
 * dossier S2, §4 et §7 : lecture en UNE instruction, borne figée pendant un
 * tirage, ordre (xid, id)). AUCUN code applicatif S2 : l'implémentation reste
 * interdite. Tables de démonstration `s2x_*` sur le banc (PostgreSQL 18.4).
 *
 * Objectif : isoler la cause du symptôme S2-d (« 200 lignes perdues » une fois
 * sous charge) sans dépendre du minutage.
 */

let h;
const q = (sql, ...p) => h.prisma.$queryRawUnsafe(sql, ...p);
const x = (sql, ...p) => h.prisma.$executeRawUnsafe(sql, ...p);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Une page : borne lue dans le MÊME instantané (première page) ou figée (pages suivantes). */
const page = async (table, curseur, limite, borneFigee = null) => {
  const lignes = await q(
    `WITH s AS (SELECT COALESCE($3::xid8, pg_snapshot_xmin(pg_current_snapshot())) AS borne)
     SELECT t.id, t.xid::text AS xid, s.borne::text AS borne FROM s
     LEFT JOIN ${table} t ON (t.xid, t.id) > ($1::xid8, $2::text) AND t.xid < s.borne
     ORDER BY t.xid, t.id LIMIT $4`,
    curseur.xid, curseur.id, borneFigee, limite,
  );
  const borne = lignes[0].borne;
  const reelles = lignes.filter((l) => l.id !== null);
  return { ids: reelles.map((l) => l.id), xids: reelles.map((l) => l.xid), borne, pleine: reelles.length === limite, dernier: reelles.at(-1) };
};

/** Un tirage complet : pages jusqu'à épuisement sous une borne figée, puis curseur = borne. */
const tirage = async (table, curseur, limite) => {
  const p1 = await page(table, curseur, limite);
  const ids = [...p1.ids];
  const xids = [...p1.xids];
  let pages = 1;
  let c = p1.dernier ? { xid: p1.dernier.xid, id: p1.dernier.id } : curseur;
  let pleine = p1.pleine;
  while (pleine) {
    // eslint-disable-next-line no-await-in-loop
    const p = await page(table, c, limite, p1.borne);
    ids.push(...p.ids);
    xids.push(...p.xids);
    pages += 1;
    pleine = p.pleine;
    if (p.dernier) c = { xid: p.dernier.xid, id: p.dernier.id };
  }
  return { ids, xids, pages, suivant: { xid: p1.borne, id: '' }, borne: p1.borne };
};

const creer = (table) => x(`CREATE TABLE ${table} (id text PRIMARY KEY, xid xid8 NOT NULL DEFAULT pg_current_xact_id(), body text NOT NULL)`);
const debut = { xid: '0', id: '' };
const triee = (xids, ids) => xids.every((v, i) => i === 0 || BigInt(xids[i - 1]) < BigInt(v) || (xids[i - 1] === v && ids[i - 1] < ids[i]));

/** Tient une transaction d'ÉCRITURE ouverte (elle possède un xid) jusqu'à `liberer()`. */
const transactionEcrivanteOuverte = async (table) => {
  let liberer;
  const fin = new Promise((r) => { liberer = r; });
  let prete;
  const pret = new Promise((r) => { prete = r; });
  const tx = h.prisma.$transaction(async (t) => {
    await t.$executeRawUnsafe(`INSERT INTO ${table} (id, body) VALUES ('retenue-' || txid_current(), 'w')`);
    prete();
    await fin;
  }, { timeout: 60_000 });
  await pret;
  return { liberer: async () => { liberer(); await tx; } };
};

before(async () => { h = await startHarness(); }, { timeout: 240_000 });
after(async () => { await h?.stop?.(); });

test('S2-X1 — pages consécutives sur un groupe de MÊME xid (100 lignes d’une transaction) + 5 transactions : tout livré, une fois, dans l’ordre (xid, id)', async (t) => {
  await creer('s2x_pages');
  await x(`INSERT INTO s2x_pages (id, body) SELECT 'a-' || lpad(g::text, 4, '0'), 'a' FROM generate_series(1, 100) g`);
  for (let i = 0; i < 5; i += 1) await x(`INSERT INTO s2x_pages (id, body) VALUES ('b-${i}', 'b')`); // eslint-disable-line no-await-in-loop
  const r = await tirage('s2x_pages', debut, 7);
  t.diagnostic(`S2-X1 : livrées ${r.ids.length} en ${r.pages} pages ; distinctes ${new Set(r.ids).size}`);
  assert.equal(r.ids.length, 105);
  assert.equal(new Set(r.ids).size, 105);
  assert.ok(triee(r.xids, r.ids), 'ordre (xid, id) strict');
});

test('S2-X2 — limites : page de taille exactement égale au reste, page vide finale, tirage suivant vide', async () => {
  await creer('s2x_limites');
  await x(`INSERT INTO s2x_limites (id, body) SELECT 'l-' || g, 'l' FROM generate_series(1, 14) g`);
  const r = await tirage('s2x_limites', debut, 7);
  const ensuite = await tirage('s2x_limites', r.suivant, 7);
  assert.equal(r.ids.length, 14);
  assert.equal(ensuite.ids.length, 0);
});

test('S2-X3 — une ligne NON validée n’est jamais livrée ; après validation, elle l’est une seule fois', async () => {
  await creer('s2x_visibilite');
  const w = await transactionEcrivanteOuverte('s2x_visibilite');
  const pendant = await tirage('s2x_visibilite', debut, 10);
  await w.liberer();
  const apres = await tirage('s2x_visibilite', pendant.suivant, 10);
  const encore = await tirage('s2x_visibilite', apres.suivant, 10);
  assert.equal(pendant.ids.length, 0);
  assert.equal(apres.ids.length, 1);
  assert.equal(encore.ids.length, 0, 'jamais relivrée');
});

test('S2-X4 — une ligne d’une transaction ANNULÉE n’est jamais livrée', async () => {
  await creer('s2x_annule');
  await h.prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`INSERT INTO s2x_annule (id, body) VALUES ('annulee', 'x')`);
    throw new Error('annulation volontaire');
  }).catch(() => {});
  await x(`INSERT INTO s2x_annule (id, body) VALUES ('validee', 'x')`);
  const r = await tirage('s2x_annule', debut, 10);
  assert.deepEqual(r.ids, ['validee']);
});

test('S2-X5 — CAUSE de S2-d isolée : une transaction d’écriture OUVERTE, même sur une autre table, retient la borne ; les lignes validées après elle sont RETENUES (pas perdues), puis livrées dès sa fin', async (t) => {
  await creer('s2x_cible');
  await creer('s2x_autre');
  const w = await transactionEcrivanteOuverte('s2x_autre'); // xid plus ancien que les insertions suivantes
  for (let i = 0; i < 50; i += 1) await x(`INSERT INTO s2x_cible (id, body) VALUES ('c-${String(i).padStart(3, '0')}', 'c')`); // eslint-disable-line no-await-in-loop
  const pendant = await tirage('s2x_cible', debut, 20);
  const [{ n }] = await q(`SELECT count(*)::int AS n FROM s2x_cible`);
  await w.liberer();
  const apres = await tirage('s2x_cible', pendant.suivant, 20);
  t.diagnostic(`S2-X5 : validées ${n} ; livrées pendant la transaction ouverte ${pendant.ids.length} ; livrées après sa fin ${apres.ids.length} ; doublons ${pendant.ids.length + apres.ids.length - new Set([...pendant.ids, ...apres.ids]).size}`);
  assert.equal(n, 50, 'les 50 lignes sont validées en base');
  assert.equal(pendant.ids.length, 0, 'symptôme S2-d : aucune livrée tant que la borne est retenue');
  assert.equal(apres.ids.length, 50, 'aucune perte : toutes livrées après la fin de la transaction ouverte');
});

test('S2-X6 — insertions validées ENTRE deux pages d’un même tirage : hors de ce tirage (borne figée), livrées au suivant, sans perte ni doublon', async () => {
  await creer('s2x_entre');
  await x(`INSERT INTO s2x_entre (id, body) SELECT 'i-' || lpad(g::text, 3, '0'), 'i' FROM generate_series(1, 30) g`);
  const p1 = await page('s2x_entre', debut, 10);
  await x(`INSERT INTO s2x_entre (id, body) VALUES ('tardive-1', 't'), ('tardive-2', 't')`);
  const ids = [...p1.ids];
  let c = { xid: p1.dernier.xid, id: p1.dernier.id };
  for (let p = await page('s2x_entre', c, 10, p1.borne); ; p = await page('s2x_entre', c, 10, p1.borne)) { // eslint-disable-line no-await-in-loop
    ids.push(...p.ids);
    if (!p.pleine) break;
    c = { xid: p.dernier.xid, id: p.dernier.id };
  }
  const suivant = await tirage('s2x_entre', { xid: p1.borne, id: '' }, 10);
  assert.equal(ids.length, 30);
  assert.deepEqual([...suivant.ids].sort(), ['tardive-1', 'tardive-2']);
});

test('S2-X7 — charge REPRODUCTIBLE (graine fixe) : 300 écritures concurrentes, tirages répétés, vidange qui ATTEND que la borne dépasse la dernière écriture → 0 perte, 0 doublon', async (t) => {
  await creer('s2x_charge');
  let graine = 20261127;
  const alea = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  const durees = Array.from({ length: 300 }, () => Math.floor(alea() * 30));
  const departs = Array.from({ length: 300 }, () => Math.floor(alea() * 200));
  const recues = [];
  let actif = true;
  let c = debut;
  const lecteur = (async () => { while (actif) { const r = await tirage('s2x_charge', c, 37); recues.push(...r.ids); c = r.suivant; await pause(3); } })(); // eslint-disable-line no-await-in-loop
  await Promise.all(durees.map(async (d, i) => {
    await pause(departs[i]);
    await h.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`INSERT INTO s2x_charge (id, body) VALUES ($1, 'c')`, `k-${String(i).padStart(3, '0')}`);
      await pause(d);
    }, { timeout: 30_000, maxWait: 30_000 });
  }));
  actif = false;
  await lecteur;
  // Vidange correcte : attendre que la borne dépasse le xid maximal écrit (au plus 10 s).
  const [{ max }] = await q(`SELECT max(xid)::text AS max FROM s2x_charge`);
  const limite = Date.now() + 10_000;
  let attendue = 0;
  for (;;) {
    const r = await tirage('s2x_charge', c, 37); // eslint-disable-line no-await-in-loop
    recues.push(...r.ids);
    c = r.suivant;
    if (BigInt(r.borne) > BigInt(max) || Date.now() > limite) break;
    attendue += 1;
    await pause(20); // eslint-disable-line no-await-in-loop
  }
  const perdues = 300 - new Set(recues).size;
  const doublons = recues.length - new Set(recues).size;
  t.diagnostic(`S2-X7 : reçues ${new Set(recues).size}/300 ; perdues ${perdues} ; doublons ${doublons} ; tours d’attente de la borne ${attendue}`);
  assert.equal(perdues, 0);
  assert.equal(doublons, 0);
});
