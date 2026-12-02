#!/usr/bin/env node
/**
 * Comptes PILOTES de recette V1 (RDC) — distinct du seed de production.
 *
 *   node scripts/seed-v1-pilote-rdc.mjs                 → SIMULATION (lecture seule, défaut)
 *   node scripts/seed-v1-pilote-rdc.mjs --appliquer     → crée les comptes absents et leurs données
 *   node scripts/seed-v1-pilote-rdc.mjs --appliquer --nouveaux-mots-de-passe
 *                                                       → régénère aussi le mot de passe des comptes pilotes existants
 *   node scripts/seed-v1-pilote-rdc.mjs --purger --appliquer
 *                                                       → retire les comptes pilotes et TOUT ce qu'ils ont créé
 *
 * Règles :
 *  - ne touche QUE les adresses de la liste `COMPTES` ci-dessous (jamais un autre compte) ;
 *  - comptes créés avec l'adresse déjà confirmée (`email_confirm: true`) : aucun e-mail n'est envoyé ;
 *  - mots de passe aléatoires, écrits UNIQUEMENT dans `backend/tmp/comptes-recette-v1.local.txt`
 *    (ignoré par git) — jamais dans le dépôt, jamais dans la sortie standard ;
 *  - les données métier passent par les VRAIS services (exploitations, parcelles, récoltes) :
 *    codes PLT-/LOT-, audit et événements `domain_events` sont ceux de la production ;
 *  - idempotent : un compte déjà présent n'est pas recréé.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(racine);

const args = new Set(process.argv.slice(2));
const APPLIQUER = args.has('--appliquer');
const PURGER = args.has('--purger');
const ROTATION = args.has('--nouveaux-mots-de-passe');
const FICHIER_IDENTIFIANTS = path.join(racine, 'tmp', 'comptes-recette-v1.local.txt');

const { env } = await import('../src/config/env.js');
const { prisma } = await import('../src/config/prisma.js');
const { supabaseAdmin } = await import('../src/config/supabase.js');
const { creerEspaceDuCompte, CLE_INSCRIPTION } = await import('../src/modules/auth/auth.service.js');
const farms = await import('../src/modules/farms/farms.service.js');
const plots = await import('../src/modules/plots/plots.service.js');
const productions = await import('../src/modules/productions/productions.service.js');
const { audit } = await import('../src/shared/audit.js');

/* ─────────────────────────── Jeu de comptes ─────────────────────────── */

const COMPTES = [
  { cle: 'superadmin', email: 'superadmin@agrikonnect.africa', role: 'SUPER_ADMIN', prenom: 'Patrice', nom: 'Kabila', espace: 'Super Admin Pilote' },
  { cle: 'admin', email: 'admin@agrikonnect.africa', role: 'ADMIN', prenom: 'Grâce', nom: 'Mbuyi', espace: 'Administration Pilote' },
  { cle: 'producteur', email: 'producteur.bandundu@agrikonnect.africa', role: 'FARMER', prenom: 'Jean-Pierre', nom: 'Mukendi' },
  { cle: 'coop', email: 'coop.kinshasa@agrikonnect.africa', role: 'COOPERATIVE_ADMIN', prenom: 'Esther', nom: 'Lukusa', cooperative: 'Coopérative Agricole de Kinshasa (CAK)' },
  { cle: 'membre', email: 'membre.coop@agrikonnect.africa', role: 'COOPERATIVE_MEMBER', prenom: 'Didier', nom: 'Nsimba' },
  { cle: 'entreprise', email: 'entreprise@agrikonnect.africa', role: 'AGRICULTURAL_COMPANY', prenom: 'Aimé', nom: 'Kalala', espace: 'AgroKwilu SARL' },
  { cle: 'agronome', email: 'agronome@agrikonnect.africa', role: 'AGRONOMIST', prenom: 'Chantal', nom: 'Ilunga' },
];
const EMAILS = new Set(COMPTES.map((c) => c.email));

/** Mot de passe aléatoire lisible (16 car., majuscules, minuscules, chiffres, symbole). */
const motDePasse = () => {
  const jeux = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#%*-_'];
  const tous = jeux.join('');
  const car = jeux.map((j) => j[randomInt(j.length)]);
  while (car.length < 16) car.push(tous[randomInt(tous.length)]);
  for (let i = car.length - 1; i > 0; i -= 1) { const k = randomInt(i + 1); [car[i], car[k]] = [car[k], car[i]]; }
  return car.join('');
};

const reqDe = (userId, organizationId) => ({
  user: { id: userId, emailConfirmed: true, phoneVerified: false },
  tenant: { organizationId, effectiveRoles: [] },
  headers: { 'user-agent': 'seed-v1-pilote-rdc' },
  ip: '127.0.0.1',
});

/** Polygone GeoJSON fermé ([lng, lat]) à partir d'un coin et de deux côtés en degrés. */
const rectangle = (lng, lat, dLng, dLat) => ({
  type: 'Polygon',
  coordinates: [[[lng, lat], [lng + dLng, lat], [lng + dLng, lat + dLat], [lng, lat + dLat], [lng, lat]]
    .map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))])],
});

/* ─────────────────────────── Cible ─────────────────────────── */

const hote = (() => {
  try { return new URL(String(env.DATABASE_URL).replace(/^postgres(ql)?:/, 'http:')).host; } catch { return '(illisible)'; }
})();
console.log(`Base cible      : ${hote}`);
console.log(`Projet Supabase : ${String(env.SUPABASE_URL).replace(/^https?:\/\/([a-z0-9]{6})[a-z0-9]*/, 'https://$1…')}`);
console.log(`Mode            : ${PURGER ? 'PURGE' : 'CRÉATION'}${APPLIQUER ? ' — APPLIQUÉ' : ' — SIMULATION (rien n’est écrit)'}\n`);

if (!supabaseAdmin) {
  console.error('SUPABASE_SERVICE_ROLE_KEY absente : impossible de gérer les comptes Supabase Auth.');
  process.exit(1);
}

const existants = new Map(
  (await prisma.profile.findMany({ where: { email: { in: [...EMAILS] } }, select: { id: true, email: true } }))
    .map((p) => [p.email, p]),
);

/** Utilisateur Supabase Auth par adresse (pagination de l'API d'administration). */
const utilisateurAuth = async (email) => {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const trouve = data.users.find((u) => (u.email ?? '').toLowerCase() === email);
    if (trouve) return trouve;
    if (data.users.length < 200) return null;
  }
  return null;
};

/* ─────────────────────────── Purge ─────────────────────────── */

if (PURGER) {
  for (const compte of COMPTES) {
    const profil = existants.get(compte.email);
    const auth = await utilisateurAuth(compte.email);
    console.log(`${compte.email.padEnd(42)} profil:${profil ? 'oui' : 'non'}  auth:${auth ? 'oui' : 'non'}`);
    if (!APPLIQUER) continue;
    if (profil) {
      const orgs = await prisma.organization.findMany({ where: { createdBy: profil.id }, select: { id: true } });
      const ids = orgs.map((o) => o.id);
      await prisma.$transaction(async (tx) => {
        await tx.cooperativeMember.deleteMany({ where: { memberUserId: profil.id } });
        if (ids.length) {
          const coops = await tx.cooperative.findMany({ where: { organizationId: { in: ids } }, select: { id: true } });
          await tx.cooperativeMember.deleteMany({ where: { cooperativeId: { in: coops.map((c) => c.id) } } });
          // Cascade : exploitations, parcelles, récoltes, adhésions, coopérative.
          await tx.organization.deleteMany({ where: { id: { in: ids } } });
        }
        await tx.profile.delete({ where: { id: profil.id } });
      });
    }
    if (auth) {
      const { error } = await supabaseAdmin.auth.admin.deleteUser(auth.id);
      if (error) console.error(`  ⚠ suppression Supabase Auth échouée : ${error.message}`);
    }
  }
  console.log(APPLIQUER ? '\n✅ Comptes pilotes retirés.' : '\nSimulation : relancer avec --appliquer pour retirer.');
  await prisma.$disconnect();
  process.exit(0);
}

/* ─────────────────────────── Création ─────────────────────────── */

for (const c of COMPTES) {
  console.log(`${c.role.padEnd(21)} ${c.email.padEnd(42)} ${existants.has(c.email) ? 'existe déjà' : 'à créer'}`);
}
if (!APPLIQUER) {
  console.log('\nSimulation : aucune écriture. Relancer avec --appliquer pour créer les comptes.');
  await prisma.$disconnect();
  process.exit(0);
}

const crop = async (slug) => {
  const c = await prisma.crop.findUnique({ where: { slug } });
  if (!c) throw new Error(`Culture « ${slug} » absente : lancer d'abord « npm run seed » (référentiels).`);
  return c.id;
};
const MANIOC = await crop('manioc');
const MAIS = await crop('mais');

const identifiants = [];
const comptes = {};

for (const c of COMPTES) {
  const deja = existants.get(c.email);
  if (deja) {
    comptes[c.cle] = { ...c, id: deja.id, cree: false };
    if (ROTATION) {
      const mdp = motDePasse();
      const { error } = await supabaseAdmin.auth.admin.updateUserById(deja.id, { password: mdp });
      if (error) throw new Error(`${c.email} : rotation du mot de passe impossible (${error.message})`);
      identifiants.push({ ...c, mdp });
    }
    continue;
  }

  const mdp = motDePasse();
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: c.email,
    password: mdp,
    email_confirm: true,
    user_metadata: { firstName: c.prenom, lastName: c.nom, locale: 'fr', countryCode: 'CD' },
    app_metadata: { [CLE_INSCRIPTION]: { accountType: c.role, cooperativeName: c.cooperative ?? null }, recettePilote: 'v1' },
  });
  if (error || !data?.user) throw new Error(`${c.email} : création Supabase impossible (${error?.message})`);

  try {
    const { organization } = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.create({
        data: {
          id: data.user.id, email: c.email, firstName: c.prenom, lastName: c.nom,
          locale: 'fr', countryCode: 'CD', emailVerifiedAt: new Date(),
        },
      });
      return creerEspaceDuCompte(tx, {
        profile, accountType: c.role, firstName: c.prenom, lastName: c.nom, countryCode: 'CD', cooperativeName: c.cooperative,
      });
    });
    comptes[c.cle] = { ...c, id: data.user.id, organizationId: organization.id, cree: true };
    identifiants.push({ ...c, mdp });
    await audit({
      action: 'recette.v1.compte_pilote',
      resource: 'profiles',
      resourceId: data.user.id,
      newValue: { email: c.email, role: c.role, organizationId: organization.id, outil: 'seed-v1-pilote-rdc' },
    });
  } catch (erreur) {
    await supabaseAdmin.auth.admin.deleteUser(data.user.id).catch(() => {});
    throw erreur;
  }
}

const orgDe = async (userId) =>
  (await prisma.membership.findFirst({ where: { userId }, orderBy: { joinedAt: 'asc' } })).organizationId;
for (const c of Object.values(comptes)) c.organizationId ??= await orgDe(c.id);

/* Données métier — uniquement pour les comptes créés à l'instant (idempotence). */

const nomsOrganisation = {
  superadmin: 'Super Admin Pilote', admin: 'Administration Pilote', entreprise: 'AgroKwilu SARL',
};
for (const [cle, nom] of Object.entries(nomsOrganisation)) {
  if (!comptes[cle]?.cree) continue;
  await prisma.organization.update({
    where: { id: comptes[cle].organizationId },
    data: { name: nom, ...(cle === 'entreprise' ? { province: 'Kwilu', currency: 'USD', description: 'Transformation et négoce de manioc et de maïs dans le Kwilu.' } : {}) },
  });
}

// Producteur — Kikwit (Kwilu, ex-Bandundu) : 1 exploitation, 2 parcelles, 2 récoltes.
if (comptes.producteur.cree) {
  const p = comptes.producteur;
  const req = reqDe(p.id, p.organizationId);
  await prisma.organization.update({ where: { id: p.organizationId }, data: { province: 'Kwilu', currency: 'CDF' } });
  const { farm } = await farms.create({
    name: 'Ferme Mukendi — Kikwit', countryCode: 'CD', province: 'Kwilu', territory: 'Kikwit', village: 'Lukolela',
    latitude: -5.0412, longitude: 18.8165, totalAreaHa: 6, workers: 4, foundedYear: 2016,
    description: 'Exploitation familiale de manioc et de maïs sur les plateaux de Kikwit.',
    cropIds: [MANIOC, MAIS],
  }, req);
  const { plot: nord } = await plots.create({
    farmId: farm.id, name: 'Parcelle Nord — manioc', geometry: rectangle(18.8120, -5.0380, 0.0012, 0.0010),
    currentCropId: MANIOC, plantingDate: new Date('2025-10-05'), status: 'GROWING',
  }, req);
  const { plot: sud } = await plots.create({
    farmId: farm.id, name: 'Parcelle Sud — maïs', geometry: rectangle(18.8150, -5.0420, 0.0015, 0.0012),
    currentCropId: MAIS, plantingDate: new Date('2026-02-10'), status: 'HARVESTED',
  }, req);
  const r1 = await productions.create({
    farmId: farm.id, plotId: nord.id, cropId: MANIOC, harvestedAt: new Date('2026-06-20'),
    season: '2026-A', quantity: 4200, unit: 'kg', quality: 'A', destination: 'Marché de Kikwit',
  }, req);
  const r2 = await productions.create({
    farmId: farm.id, plotId: sud.id, cropId: MAIS, harvestedAt: new Date('2026-07-08'),
    season: '2026-A', quantity: 1650, unit: 'kg', quality: 'B', destination: 'Coopérative CAK',
  }, req);
  p.donnees = [
    `Exploitation « ${farm.name} »`,
    `Parcelles ${nord.code} (${nord.areaHa} ha) et ${sud.code} (${sud.areaHa} ha)`,
    `Récoltes ${r1.production.lotCode} (manioc 4 200 kg) et ${r2.production.lotCode} (maïs 1 650 kg)`,
  ];
}

// Membre de coopérative — petite exploitation à Maluku (Kinshasa).
if (comptes.membre.cree) {
  const m = comptes.membre;
  const req = reqDe(m.id, m.organizationId);
  const { farm } = await farms.create({
    name: 'Champ Nsimba — Maluku', countryCode: 'CD', province: 'Kinshasa', territory: 'Maluku',
    latitude: -4.0640, longitude: 15.5560, totalAreaHa: 2, cropIds: [MANIOC],
  }, req);
  const { plot } = await plots.create({
    farmId: farm.id, name: 'Parcelle unique', geometry: rectangle(15.5550, -4.0650, 0.0010, 0.0010),
    currentCropId: MANIOC, status: 'PLANTED',
  }, req);
  m.donnees = [`Exploitation « ${farm.name} »`, `Parcelle ${plot.code} (${plot.areaHa} ha)`];
}

// Coopérative de Kinshasa — détails légaux et adhésions actives.
if (comptes.coop.cree) {
  const c = comptes.coop;
  await prisma.organization.update({
    where: { id: c.organizationId },
    data: { province: 'Kinshasa', currency: 'CDF', description: 'Coopérative de producteurs de manioc et de maïs (Kinshasa et Kwilu).' },
  });
  const coop = await prisma.cooperative.update({
    where: { organizationId: c.organizationId },
    data: { legalStatus: 'Société coopérative (OHADA)', foundedYear: 2019, province: 'Kinshasa', territory: 'N’Sele', description: 'Collecte, stockage et vente groupée.' },
  });
  for (const membre of [comptes.producteur, comptes.membre]) {
    await prisma.cooperativeMember.upsert({
      where: { cooperativeId_memberUserId: { cooperativeId: coop.id, memberUserId: membre.id } },
      update: {},
      create: {
        cooperativeId: coop.id, memberUserId: membre.id, memberOrganizationId: membre.organizationId,
        status: 'ACTIVE', joinedAt: new Date('2025-01-15'), invitedBy: c.id,
        consentScopes: ['profile', 'plots', 'productions'], consentRecordedAt: new Date(),
      },
    });
  }
  c.donnees = ['Coopérative active (Kinshasa)', 'Membres actifs : Jean-Pierre Mukendi (Kikwit), Didier Nsimba (Maluku)'];
}

/* Identifiants : fichier local ignoré par git, jamais affichés. */
if (identifiants.length) {
  fs.mkdirSync(path.dirname(FICHIER_IDENTIFIANTS), { recursive: true });
  const lignes = [
    `# Comptes pilotes de recette V1 — généré le ${new Date().toISOString()}`,
    '# CONFIDENTIEL : ne pas committer, ne pas partager en clair. Fichier ignoré par git (tmp/).',
    '',
    ...identifiants.map((i) => `${i.role.padEnd(21)} ${i.email.padEnd(42)} ${i.mdp}`),
    '',
  ];
  const precedent = fs.existsSync(FICHIER_IDENTIFIANTS) ? `${fs.readFileSync(FICHIER_IDENTIFIANTS, 'utf8')}\n` : '';
  fs.writeFileSync(FICHIER_IDENTIFIANTS, precedent + lignes.join('\n'), { mode: 0o600 });
}

console.log('\nRésultat :');
for (const c of Object.values(comptes)) {
  console.log(`  ${c.cree ? '✓ créé  ' : '• présent'} ${c.role.padEnd(21)} ${c.email}`);
  for (const d of c.donnees ?? []) console.log(`             ${d}`);
}
console.log(identifiants.length
  ? `\nMots de passe (${identifiants.length}) écrits dans ${path.relative(racine, FICHIER_IDENTIFIANTS)} — non affichés.`
  : '\nAucun nouveau mot de passe (comptes déjà présents ; --nouveaux-mots-de-passe pour en régénérer).');
await prisma.$disconnect();
