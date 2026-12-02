#!/usr/bin/env node
/**
 * Comptes PILOTES de recette V1 (RDC) — distinct du seed de production.
 *
 *   node scripts/seed-v1-pilote-rdc.mjs                 → SIMULATION (lecture seule, défaut)
 *   node scripts/seed-v1-pilote-rdc.mjs --appliquer     → crée les comptes absents et leurs données,
 *                                                         puis le contenu public pilote (2 exploitations
 *                                                         publiques, 3 actualités publiées) s'il manque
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
const blog = await import('../src/modules/blog/blog.service.js');
const { uniqueSlug } = await import('../src/shared/slug.js');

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

/* ─────────────────── Contenu public pilote (idempotent) ───────────────────
 * Finition V1 (2026-12-02) : 2 exploitations PUBLIQUES et 3 actualités PUBLIÉES
 * pour la recette des pages publiques. Rejouable sans doublon : exploitation
 * retrouvée par NOM dans l'organisation propriétaire, article par SLUG.
 * Passe par les vrais services (création transactionnelle, publication, audit,
 * outbox). Contenu de recette : aucune statistique, aucun partenaire ni aucun
 * résultat inventé. Images : celles du site web AgriKonnect (servies en https).
 */
const IMAGES_SITE = 'https://agrikonnectweb.onrender.com/assets';
const EXPLOITATIONS_PUBLIQUES = [
  {
    proprietaire: 'producteur',
    cultures: ['manioc', 'mais'],
    payload: {
      name: 'Ferme Pilote Agro-Écologique de Kikwit — Kwilu', farmType: 'FAMILIALE',
      countryCode: 'CD', province: 'Kwilu', territory: 'Kikwit', village: 'Kazamba',
      latitude: -5.0300, longitude: 18.8050, totalAreaHa: 4.5, foundedYear: 2018,
      description: 'Exploitation pilote de recette V1 : manioc et maïs en association, couverture du sol et rotation des cultures sur les plateaux de Kikwit.',
    },
    parcelles: [
      { nom: 'Bloc A — manioc', culture: 'manioc', statut: 'GROWING', plantation: '2025-10-12', geometrie: [18.8040, -5.0310, 0.0013, 0.0013] },
      { nom: 'Bloc B — maïs', culture: 'mais', statut: 'HARVESTED', plantation: '2026-02-15', geometrie: [18.8060, -5.0295, 0.0011, 0.0011] },
    ],
    recoltes: [
      { parcelle: 'Bloc B — maïs', culture: 'mais', date: '2026-07-10', campagne: '2026-A', quantite: 1800 },
      { parcelle: 'Bloc A — manioc', culture: 'manioc', date: '2026-05-28', campagne: '2026-A', quantite: 3900 },
    ],
  },
  {
    proprietaire: 'coop',
    cultures: ['manioc', 'mais'],
    payload: {
      name: 'Domaine Agricole de Maluku — Kinshasa', farmType: 'SEMI_INDUSTRIELLE',
      countryCode: 'CD', province: 'Kinshasa', territory: 'Maluku', village: 'Maluku',
      latitude: -4.0700, longitude: 15.5300, totalAreaHa: 12, foundedYear: 2020,
      description: 'Domaine pilote de recette V1 rattaché à la Coopérative Agricole de Kinshasa : manioc et maïs destinés à la vente groupée.',
    },
    parcelles: [
      { nom: 'Plateau Nord — manioc', culture: 'manioc', statut: 'GROWING', plantation: '2025-11-03', geometrie: [15.5280, -4.0720, 0.0025, 0.0025] },
      { nom: 'Plateau Sud — maïs', culture: 'mais', statut: 'HARVESTED', plantation: '2026-03-01', geometrie: [15.5310, -4.0690, 0.0018, 0.0018] },
    ],
    recoltes: [
      { parcelle: 'Plateau Sud — maïs', culture: 'mais', date: '2026-07-22', campagne: '2026-A', quantite: 9500 },
      { parcelle: 'Plateau Nord — manioc', culture: 'manioc', date: '2026-04-15', campagne: '2025-B', quantite: 21000 },
      { parcelle: 'Plateau Sud — maïs', culture: 'mais', date: '2026-01-18', campagne: '2025-B', quantite: 8200 },
    ],
  },
];
/*
 * Actualités pilotes : dates de publication FIXES et échelonnées (passées),
 * pour que l'accueil affiche les 3 plus récentes et la liste les 4 dans
 * l'ordre `publishedAt` décroissant. `blog.createPost` date la publication
 * à « maintenant » : le seed aligne ensuite `publishedAt` sur la date prévue
 * (idempotent, tracé dans l'audit).
 */
const ACTUALITES = [
  {
    slug: 'lancement-plateforme-agrikonnect-africa-rdc',
    publishedAt: '2026-11-10T09:00:00.000Z',
    title: 'Lancement de la plateforme numérique AgriKonnect Africa en RDC',
    summary: 'La V1 d’AgriKonnect Africa ouvre aux producteurs, coopératives et entreprises agricoles congolais un espace sécurisé pour gérer exploitations, parcelles et récoltes.',
    imageUrl: `${IMAGES_SITE}/champs-manioc-DmgCoWr-.jpg`,
    content: [
      'AgriKonnect Africa met en service sa première version (V1 « Fondation ») en République démocratique du Congo.',
      'Chaque producteur, coopérative ou entreprise agricole dispose d’un espace sécurisé, sur le Web et sur mobile, pour enregistrer ses exploitations, délimiter ses parcelles et déclarer ses récoltes. Les données de chaque organisation restent isolées : une organisation n’accède jamais aux données d’une autre sans autorisation.',
      'Cette version pose aussi les bases des services à venir : marché agricole, logistique, appui agronomique et traçabilité, qui s’appuieront sur les mêmes comptes et les mêmes données.',
      'Les profils publics que les producteurs choisissent de publier sont consultables sur la carte et dans l’annuaire des exploitations.',
    ].join('\n\n'),
  },
  {
    slug: 'itineraires-techniques-manioc-mais-grand-bandundu',
    publishedAt: '2026-11-17T09:00:00.000Z',
    title: 'Bonnes pratiques d’itinéraires techniques pour le manioc et le maïs dans le Grand Bandundu',
    summary: 'Préparation du sol, choix des boutures et des semences, calendrier et suivi : les repères à consigner parcelle par parcelle pour piloter manioc et maïs.',
    imageUrl: `${IMAGES_SITE}/mais-DHO4VfMh.jpg`,
    content: [
      'Le manioc et le maïs occupent une place centrale dans les exploitations du Kwilu, du Kwango et du Mai-Ndombe. Un itinéraire technique bien documenté aide à comparer les saisons et à décider en connaissance de cause.',
      'Préparation du sol : noter la date de défrichage ou de labour, le type de sol observé et les apports éventuels (compost, fumure organique).',
      'Matériel végétal : pour le manioc, privilégier des boutures saines prélevées sur des plants vigoureux ; pour le maïs, utiliser des semences dont l’origine est connue. Consigner la variété et la provenance.',
      'Calendrier : enregistrer la date de plantation ou de semis, les sarclages et la date de récolte. Ces repères permettent d’estimer la durée réelle du cycle sur chaque parcelle.',
      'Suivi : déclarer chaque récolte avec sa quantité et son unité. AgriKonnect calcule alors le rendement à partir de la surface de la parcelle et conserve l’historique des cultures successives, utile pour organiser la rotation.',
      'Ces conseils sont généraux : les choix techniques précis doivent être adaptés aux conditions locales, avec l’appui d’un agronome si nécessaire.',
    ].join('\n\n'),
  },
  {
    slug: 'tracabilite-parcelles-structuration-cooperatives',
    publishedAt: '2026-11-24T09:00:00.000Z',
    title: 'Traçabilité des parcelles et structuration des coopératives agricoles',
    summary: 'Codes de parcelle PLT, codes de lot LOT et adhésions avec consentement : comment la V1 prépare la traçabilité et la vente groupée des coopératives.',
    imageUrl: `${IMAGES_SITE}/cooperative-BI1O2xkS.jpg`,
    content: [
      'Chaque parcelle enregistrée sur AgriKonnect reçoit un code unique au format PLT, et chaque récolte déclarée un code de lot au format LOT. Ces codes relient une production à sa parcelle et à son exploitation.',
      'Pour les coopératives, la V1 organise l’adhésion des membres : invitation, import d’une liste de membres, et consentement explicite de chaque membre sur les données qu’il accepte de partager (profil, parcelles, récoltes).',
      'La coopérative dispose ainsi d’une vue consolidée de la production de ses membres, limitée à ce que chacun a autorisé.',
      'Ces fondations préparent les services des versions suivantes, comme les offres groupées sur le marché agricole et la traçabilité certifiée des lots.',
    ].join('\n\n'),
  },
  {
    slug: 'annuaire-carte-exploitations-publiques',
    publishedAt: '2026-12-01T09:00:00.000Z',
    title: 'Annuaire et carte des exploitations publiques : rendre visibles les producteurs congolais',
    summary: 'Les exploitations qui choisissent de publier leur profil apparaissent sur la carte et dans l’annuaire public d’AgriKonnect Africa, sans exposer de donnée personnelle.',
    imageUrl: `${IMAGES_SITE}/carte-parcelle-CXYx0PM-.jpg`,
    content: [
      'Sur AgriKonnect Africa, la publication d’une exploitation est un choix de son responsable : rien n’est rendu public par défaut.',
      'Une fois publiée, l’exploitation dispose d’une page publique (nom, localisation, superficie, cultures, description) et apparaît sur la carte et dans l’annuaire. Les coordonnées personnelles du producteur et le détail de ses parcelles restent privés.',
      'Cette visibilité aide les acheteurs, les coopératives et les partenaires à identifier les zones de production, par exemple le manioc et le maïs du Kwilu ou de la périphérie de Kinshasa.',
      'Le responsable peut retirer la publication à tout moment depuis son espace : la page publique cesse alors d’être accessible.',
    ].join('\n\n'),
  },
];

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

/** État du contenu public pilote (lecture seule) — affiché aussi en simulation. */
const organisationDuCompte = async (cle) => {
  const profil = existants.get(COMPTES.find((c) => c.cle === cle).email);
  if (!profil) return null;
  return (await prisma.membership.findFirst({ where: { userId: profil.id }, orderBy: { joinedAt: 'asc' } }))?.organizationId ?? null;
};
console.log('\nContenu public pilote :');
for (const e of EXPLOITATIONS_PUBLIQUES) {
  const org = await organisationDuCompte(e.proprietaire);
  const farm = org ? await prisma.farm.findFirst({ where: { organizationId: org, name: e.payload.name, deletedAt: null } }) : null;
  const etat = !farm ? 'à créer et publier' : farm.isPublic ? 'présente et publique' : 'présente, à publier';
  const nbParcelles = farm ? await prisma.plot.count({ where: { farmId: farm.id, deletedAt: null } }) : 0;
  const nbRecoltes = farm ? await prisma.production.count({ where: { farmId: farm.id, deletedAt: null } }) : 0;
  console.log(`  exploitation  ${e.payload.name.padEnd(52)} ${etat} · parcelles ${nbParcelles}/${e.parcelles.length} · récoltes ${nbRecoltes}/${e.recoltes.length}`);
}
for (const a of ACTUALITES) {
  const post = await prisma.blogPost.findUnique({ where: { slug: a.slug } });
  const etat = !post ? 'à créer et publier' : post.status === 'PUBLISHED' ? 'présente et publiée' : 'présente, à publier';
  const aDater = post?.publishedAt && post.publishedAt.toISOString() !== a.publishedAt ? ' (date à aligner)' : '';
  console.log(`  actualité     ${a.slug.padEnd(52)} ${etat}${aDater}`);
}

if (!APPLIQUER) {
  console.log('\nSimulation : aucune écriture. Relancer avec --appliquer pour créer les comptes et le contenu public.');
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

/* Contenu public pilote — appliqué à chaque exécution, sans doublon. */
const contenuPublic = [];
for (const e of EXPLOITATIONS_PUBLIQUES) {
  const proprio = comptes[e.proprietaire];
  const req = reqDe(proprio.id, proprio.organizationId);
  let farm = await prisma.farm.findFirst({ where: { organizationId: proprio.organizationId, name: e.payload.name, deletedAt: null } });
  if (!farm) {
    const cropIds = [];
    for (const slug of e.cultures) cropIds.push(await crop(slug));
    // Même chemin que l'API : création, audit et outbox dans une seule transaction.
    ({ farm } = await prisma.$transaction((tx) => farms.create({ ...e.payload, cropIds }, req, tx)));
    contenuPublic.push(`✓ exploitation créée   ${farm.name}`);
  } else {
    contenuPublic.push(`• exploitation présente ${farm.name}`);
  }
  if (!farm.isPublic) {
    await farms.publish(farm.id, true, req);
    contenuPublic.push(`✓ exploitation publiée  ${farm.name} (/public/farms/${farm.slug})`);
  }
  // Parcelles (clé : nom dans l'exploitation) et récoltes (clé : parcelle + culture + date).
  const parcellesParNom = {};
  for (const p of e.parcelles) {
    let plot = await prisma.plot.findFirst({ where: { farmId: farm.id, name: p.nom, deletedAt: null } });
    if (!plot) {
      ({ plot } = await plots.create({
        farmId: farm.id, name: p.nom, geometry: rectangle(...p.geometrie),
        currentCropId: await crop(p.culture), plantingDate: new Date(p.plantation), status: p.statut,
      }, req));
      contenuPublic.push(`✓ parcelle créée       ${plot.code} (${plot.areaHa} ha) — ${farm.name}`);
    }
    parcellesParNom[p.nom] = plot;
  }
  for (const r of e.recoltes) {
    const plot = parcellesParNom[r.parcelle];
    const cropId = await crop(r.culture);
    const harvestedAt = new Date(`${r.date}T08:00:00.000Z`);
    const existe = await prisma.production.findFirst({ where: { farmId: farm.id, plotId: plot.id, cropId, harvestedAt, deletedAt: null } });
    if (!existe) {
      const { production } = await productions.create({
        farmId: farm.id, plotId: plot.id, cropId, harvestedAt, season: r.campagne, quantity: r.quantite, unit: 'kg',
      }, req);
      contenuPublic.push(`✓ récolte déclarée     ${production.lotCode} (${r.culture}, ${r.date}) — ${farm.name}`);
    }
  }
}

/* Coopérative pilote : profil public activé (nom, type, lien) pour la fiche « organisation de rattachement ». */
{
  const coopOrg = await prisma.organization.findUnique({ where: { id: comptes.coop.organizationId }, select: { id: true, name: true, slug: true, settings: true } });
  const settings = coopOrg.settings ?? {};
  if (settings.publicProfile !== true || !coopOrg.slug) {
    const slug = coopOrg.slug ?? await uniqueSlug(coopOrg.name, async (candidat) => Boolean(await prisma.organization.findFirst({ where: { slug: candidat } })));
    const publicFields = [...new Set([...(settings.publicFields ?? []), 'description'])];
    await prisma.organization.update({ where: { id: coopOrg.id }, data: { slug, settings: { ...settings, publicProfile: true, publicFields } } });
    await audit({
      action: 'recette.v1.cooperative_publiee',
      resource: 'organizations',
      resourceId: coopOrg.id,
      oldValue: { slug: coopOrg.slug, publicProfile: settings.publicProfile ?? null },
      newValue: { slug, publicProfile: true, publicFields, outil: 'seed-v1-pilote-rdc' },
    });
    contenuPublic.push(`✓ coopérative publiée  ${coopOrg.name} (/public/cooperatives/${slug})`);
  } else {
    contenuPublic.push(`• coopérative publique ${coopOrg.name}`);
  }
}
const auteur = comptes.superadmin;
const reqAuteur = reqDe(auteur.id, auteur.organizationId);
for (const a of ACTUALITES) {
  const { publishedAt, ...champs } = a;
  const post = await prisma.blogPost.findUnique({ where: { slug: a.slug } });
  if (!post) {
    await blog.createPost({ ...champs, authorName: 'Équipe AgriKonnect Africa', status: 'PUBLISHED' }, reqAuteur);
    contenuPublic.push(`✓ actualité publiée    ${a.slug}`);
  } else if (post.status !== 'PUBLISHED') {
    await blog.updatePost(post.id, { status: 'PUBLISHED' }, reqAuteur);
    contenuPublic.push(`✓ actualité republiée  ${a.slug}`);
  } else {
    contenuPublic.push(`• actualité présente   ${a.slug}`);
  }
  // Date de publication prévue (échelonnement) : alignée seulement si elle diffère.
  const publiee = await prisma.blogPost.findUnique({ where: { slug: a.slug }, select: { id: true, publishedAt: true } });
  if (publiee && publiee.publishedAt?.toISOString() !== publishedAt) {
    await prisma.blogPost.update({ where: { id: publiee.id }, data: { publishedAt: new Date(publishedAt) } });
    await audit({
      action: 'recette.v1.actualite_datee',
      resource: 'blog_posts',
      resourceId: publiee.id,
      oldValue: { publishedAt: publiee.publishedAt },
      newValue: { publishedAt, outil: 'seed-v1-pilote-rdc' },
    });
    contenuPublic.push(`✓ actualité datée      ${a.slug} → ${publishedAt.slice(0, 10)}`);
  }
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
if (contenuPublic.length) {
  console.log('\nContenu public pilote :');
  for (const ligne of contenuPublic) console.log(`  ${ligne}`);
}
console.log(identifiants.length
  ? `\nMots de passe (${identifiants.length}) écrits dans ${path.relative(racine, FICHIER_IDENTIFIANTS)} — non affichés.`
  : '\nAucun nouveau mot de passe (comptes déjà présents ; --nouveaux-mots-de-passe pour en régénérer).');
await prisma.$disconnect();
