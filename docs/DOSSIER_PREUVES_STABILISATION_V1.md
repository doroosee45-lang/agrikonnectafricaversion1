# Dossier de preuves : stabilisation V1 (lot du 27/11/2026)

**Destinataire :** responsable du projet et architecte logiciel.
**Périmètre :** V1 exclusivement.

**Ce qui n'a pas été fait :**
- aucune migration ;
- aucune écriture sur Supabase ;
- aucune réparation de compte réel ;
- aucun déploiement, aucune fusion, aucun changement de branche ;
- aucune opération Git qui modifie l'état ;
- aucune fonctionnalité V2 à V5.

**Statuts utilisés :**
- **CONÇU** : décrit, non codé ;
- **IMPLÉMENTÉ** : codé localement, non committé ;
- **TESTÉ** : exécuté sur le banc (PostgreSQL 18.4 embarqué, faux GoTrue), avec la base réelle rendue injoignable ;
- **VALIDÉ** : environnement réel, sans limite majeure.

**Rien n'est VALIDÉ**, à une exception près : **L1 et L2 ont été lues sur Supabase réel**, en lecture seule, sur votre autorisation.

---

## 0. Synthèse des statuts

| Sujet | Statut | Preuve principale | Réserve |
|---|---|---|---|
| TX-1 : plus de FARMER arbitraire, rôle d'origine conservé | IMPLÉMENTÉ, **TESTÉ** | TX1-R1 à R9 (9/9) ; contre-preuve sur `HEAD` 0/8 | `app_metadata` non vérifié sur Supabase réel |
| TX-1 : comptes anciens sans type fiable | IMPLÉMENTÉ, **TESTÉ** | TX1-R4, R5, R8 : `RECOVERY_PENDING`, aucun rôle, aucune organisation | Aucun circuit de résolution (TX1-C1) |
| TX-3 : verrou par administrateur, ensembles normalisés | IMPLÉMENTÉ, **TESTÉ** | TX3-3 à TX3-7a ; contre-preuve sur `HEAD` (TX3-3 et TX3-6 en échec) | Saturation du pool par les attentes de verrou (TX3-7b) |
| JOBS-1 / POOL-1 | Code inchangé ; **TESTÉ** | JOBS-1d et JOBS-1e, 3 répétitions identiques ; tentatives clients mesurées | Chevauchement entre instances mesuré, non corrigé |
| Supabase L1 et L2 | **Lues sur Supabase réel** | PostgreSQL 17.11 ; `messages` 48 Ko, environ 16 lignes | `count(*)` non autorisé, non exécuté |
| Supabase L3 et L4 | **CONÇU** (non exécuté) | Syntaxe L4 exécutée sur le banc | Autorisation requise |
| S2 | **CONÇU** (aucun code) | S2-K1 et S2-K2 (banc) ; dossier §15 | Aucune mesure PgBouncer ; plan Expo SQLite non exécuté |

## 1. État Git (lecture seule)

**Commandes exécutées, toutes en lecture :**
- `git branch --show-current`, `git rev-parse --short HEAD` ;
- `git merge-base --is-ancestor correction/backend-v1 HEAD` ;
- `git log correction/backend-v1..HEAD` ;
- `git status --porcelain` ;
- `git diff --numstat`.

| Élément | Valeur |
|---|---|
| Branche du répertoire | `feature/push-fcm`, `HEAD` = `0676118` |
| `correction/backend-v1` | `2f58624`, **ancêtre** de `HEAD`. Aucun commit de `correction/backend-v1` ne manque à `HEAD`. |
| Commits de plus sur `feature/push-fcm` | **22** (§1.1) |
| Entrées non committées | **99**, avec ce dossier (§1.2). L'instruction en citait 97 ; s'y ajoutent `curseurStableS2Complement.e2e.test.mjs` et ce dossier. |

### 1.1 Les 22 commits de `feature/push-fcm` absents de `correction/backend-v1`

Auteur Git de tous les commits : `doroosee45`, l'identité Git de ce poste. Classement : **V1** (CdC V1 Fondation), **V1 à confirmer** (présent dans d'autres cahiers, non nommé dans le CdC V1), **outillage** (sans effet fonctionnel).

| Commit | Date | Objet | Zone | Classement |
|---|---|---|---|---|
| `23f4460` | 25/11 | Push FCM côté serveur (compte de service, `register-token`, `send-test`) | Backend | V1 à confirmer : le CdC V1 cite « I6 — Notifications et modération », pas le push |
| `564f6a5` | 25/11 | Push FCM côté Mobile (permission, jeton, 3 états) | Mobile | V1 à confirmer (idem) |
| `c5c5e85` | 25/11 | Modules natifs des appels | Mobile | **À ARBITRER** : appels audio absents du CdC V1 |
| `4a28786` | 25/11 | Proposition écran de discussion | docs | V1 (messagerie, §3.1) |
| `1d29f58` | 25/11 | Plus de plantage Firebase et appels dans Expo Go | Mobile | V1 (stabilité) ; partie appels à arbitrer |
| `d8e6a06` | 25/11 | Fiche contact, historique d'appels, présence, accusé « reçu » (sans migration) | Backend | Messagerie V1 ; historique d'appels **à arbitrer** |
| `10edd7d` | 25/11 | Écran de discussion 1-à-1 | Mobile | V1 (messagerie) |
| `ba1ad0c` | 25/11 | Refonte visuelle de la liste des discussions | Mobile | V1 |
| `d9991e9` | 25/11 | Liens vers des écrans V2 à V5 retirés, tests V1 | Mobile | V1 (périmètre) |
| `6823eeb` | 25/11 | Configuration EAS (APK interne) | Mobile | Outillage |
| `b5229f4` | 25/11 | Projet EAS | Mobile | Outillage |
| `697a6a3` | 25/11 | Conflit de manifeste des notifications | Mobile | Outillage, construction |
| `6959b57` | 26/11 | Plantage « ExpoSQLite » dans l'APK | Mobile | V1 (hors ligne) |
| `8ca0975` | 26/11 | Écran d'appel plein écran, micro, bouton « Fichier » | Mobile | Appels **à arbitrer** ; bouton « Fichier » : V1 (messagerie) |
| `5fef103` | 26/11 | « items.map is not a function » sur les écrans Vérification | Mobile + test Backend | V1 |
| `2fa9e7b` | 26/11 | Liens `/organization/{orders,offers,transport}` (422) | Mobile | V1 (retrait de liens V2) |
| `a82c2ab` | 26/11 | Logo pour l'icône et le démarrage | Mobile | Outillage, identité visuelle |
| `7e866e7` | 26/11 | Logo source | Mobile | Outillage |
| `7c8fe01` | 26/11 | Invite POST_NOTIFICATIONS, nouvel essai | Mobile | V1 à confirmer (push) |
| `f178b76` | 26/11 | Scripts d'inventaire (lecture seule) et de **purge** des comptes (simulation par défaut) | Backend | Outillage d'exploitation. **Le script de purge est destructif en mode réel** : il n'a jamais été lancé dans ce lot. |
| `e66273e` | 26/11 | Barre de saisie au-dessus du clavier | Mobile | V1 |
| `0676118` | 26/11 | Parité Web ↔ Mobile, hors ligne réel | Mobile | V1 |

**Hors V1 au sens strict : aucun commit** n'ajoute de module V2 à V5. Les **appels audio** et l'**historique d'appels** ne figurent pas dans le CdC V1 : il vous revient de les classer.

### 1.2 Inventaire des modifications non committées

**Appartenance :**
- **7 entrées de l'autre contributeur**, non touchées. Empreintes SHA-256, identiques au début des missions :

| Fichier | Empreinte |
|---|---|
| `apps/web/package.json` | `0e26aad8d0cf` |
| `apps/web/package-lock.json` | `37561313d34b` |
| `apps/web/src/App.tsx` | `d6498d99ad29` |
| `apps/web/src/pages/public/Home.tsx` | `c587ad02e3a8` |
| `apps/web/src/pages/public/MapPage.tsx` | `2a181a93de82` |
| `tr.md` | `60a777a7252a` |
| `app.json` | `b7c55adf9886` |

- **Toutes les autres entrées sont de moi**, sur les missions de cette session. Elles relèvent toutes de la stabilisation V1 : parité, retrait de liens V2 à V5, hors ligne, tests, documentation, TX-1, TX-3 et S2.
- **Aucune modification non committée n'ajoute de périmètre hors V1.**

La liste complète, avec les lignes ajoutées et retirées par fichier, est en **annexe A**.

## 2. TX-1 : vérification finale

### 2.1 Points demandés et preuves

| Point | Où (extraits en §9) | Preuve d'exécution | Statut |
|---|---|---|---|
| Validation serveur des types de compte | `auth.schema.js:27-45`. `z.enum` des **7** types en libre-service : FARMER, COOPERATIVE_ADMIN, AGRICULTURAL_COMPANY, BUYER, SUPPLIER, TRANSPORTER, INVESTOR. `validate.js:18-30` remplace le corps par la version nettoyée, sans les champs inconnus. | TX1-R9 : SUPER_ADMIN, ADMIN, MODERATOR, AGRONOMIST, SUPPORT_AGENT et ACADEMIA_ADMIN → **422** | TESTÉ |
| Impossibilité d'injecter un rôle privilégié | **À l'inscription :** champs `roles`, `role`, `app_metadata` et `agrikonnect_registration` ignorés. **À la récupération :** `typeLibreService` rejette tout type hors des 7. **Dans tous les cas :** `user_metadata` n'est jamais lu pour le rôle. | TX1-R9 : BUYER avec champs injectés → rôle `BUYER`, `app_metadata = {accountType: BUYER}`. TX1-R4 : `user_metadata.accountType = SUPER_ADMIN` → aucun rôle. TX1-R5 : `app_metadata.accountType = SUPER_ADMIN` → ignoré. | TESTÉ |
| `accountType` écrit dans `app_metadata` par le serveur | `auth.service.js:135-148` : `supabaseAdmin.auth.admin.createUser`, clé de **service**. Seul ce chemin écrit `app_metadata` dans `src/`. | TX1-R1 et R9 lisent la valeur écrite (faux GoTrue) | TESTÉ sur le banc ; **non vérifié sur Supabase réel** |
| Comptes sans type fiable | `auth.service.js:835-893` : profil seul, `status = RECOVERY_PENDING`, aucune organisation, aucune adhésion. Refus 403 `recoveryPending` après le mot de passe (`:336-342`, `:451-454`) et dans le middleware (`auth.js:52-58`). | TX1-R4, R5, R8 | TESTÉ |
| **Aucun rôle ni organisation attribué aux anciens comptes non identifiés** | Même code | TX1-R4 : `rôles []`, `organisations 0`, après 3 connexions | TESTÉ |
| Compatibilité de `RECOVERY_PENDING` avec le schéma et les contrats | `profiles.status` est un `String` libre (`schema.prisma:189`) : **aucune migration**. OpenAPI : statut de profil non énuméré. Types Web et Mobile : pas d'union fermée. | Recherche exhaustive dans `src/`, `openapi.json` et les services Web et Mobile | ANALYSÉ |
| Limite de contrat | `admin.schema.js:30` (filtre `ACTIVE`, `SUSPENDED`, `DELETED`) et `:47` (changement de statut `ACTIVE`, `SUSPENDED`) n'acceptent pas `RECOVERY_PENDING` | TX1-C1 (constat) | TESTÉ |
| Audit transactionnel de la réparation | `audit({ db: tx, … })` dans la **même** transaction que la création (`:860-870`, `:880-890`) | TX1-R7 : panne injectée → **ni profil ni audit** ; la reprise produit 1 audit | TESTÉ |
| Connexions concurrentes | Verrou `pg_advisory_xact_lock('auth:recuperation:<id>')`, puis revérification (`:838-841`) | TX1-R6 : 10 connexions → **10 × 200**, 1 organisation, 1 audit. Contre-preuve sur `HEAD` : **8 × 409** sur 10. | TESTÉ |
| Idempotence | La revérification sous verrou renvoie `created: false` | TX1-R4 : 3 connexions → 1 audit `recovery_pending`. TX1-R6 : connexion répétée → aucun audit de plus. | TESTÉ |
| Absence de régression (inscription, connexion) | Voir §2.2 | Suites e2e | TESTÉ |

### 2.2 Non-régression des parcours d'inscription et de connexion (lot précédent, code TX-1 identique)

| Suite | Résultat |
|---|---|
| reconciliationComptesV1 | 4/4 |
| transactionsV1 | 5/5 |
| mfaLogin | 6/6 |
| verifyEmail | 10/10 |
| otpVerification | 10/10 |
| adminUsers | 14/14 |
| stabilisationV1 | 6/6 |
| revueFinaleV1 | 8/8 |
| idempotenceV1 | 11/11 |
| revueContradictoireV1 | 18 réussis, 4 ignorés, 3 `todo` (inchangé) |
| authShortcut (unitaire) | 16/16 |
| req-v1.integration | 50/50 |

Une seule assertion existante a été modifiée : **RC-2** attend désormais `BUYER` au lieu de `FARMER`. C'est l'effet voulu par l'arbitrage, justifié en commentaire dans le test.

### 2.3 Constat TX1-C1 (non corrigé, décision attendue)

- Un administrateur peut passer un compte `RECOVERY_PENDING` à `ACTIVE` (`PATCH /admin/users/:id/status`, motif requis, audité).
- Le compte se connecte alors (**200**) **sans aucun rôle ni organisation**. Aucun rôle n'est attribué automatiquement.
- Le filtre `GET /admin/users?status=RECOVERY_PENDING` n'est pas utilisable. Le 403 mesuré vient du compte de test, qui n'est **pas** administrateur : ce n'est pas une preuve sur le schéma. Mais le schéma `admin.schema.js:30` n'accepte pas cette valeur (422, ANALYSÉ).
- Il n'existe donc **aucun circuit de résolution contrôlé**.

## 3. TX-3 : vérification finale

### 3.1 Points demandés et preuves

| Point | Où (`messaging.service.js`) | Preuve | Statut |
|---|---|---|---|
| Clé de verrouillage | `:343`, `cleVerrouGroupe(admin, nom)` → `conversation:GROUP:<orgAdmin>:GRP:<nom>` ; utilisée `:370` (`pg_advisory_xact_lock(hashtextextended(…, 0))`) | TX3-3 | TESTÉ |
| Portée de l'organisation administratrice | `:348`, `admin = String(req.tenant.organizationId).trim()`, placé en tête (`:350`). Comparaison `participantOrgIds[0] === admin` (`:379`). | TX3-3, TX3-7a | TESTÉ |
| Normalisation des identifiants | `:336`, `normaliserIdsOrg` : `String`, `trim`, sans vide, sans doublon, ordre conservé | TX3-5 (identifiant `' <id> '` avec espaces, doublons) | TESTÉ |
| Comparaison comme ensembles uniques | `:337-341`, `memesMembres` : normalisation, tri, comparaison élément par élément | TX3-4 : même taille, membres différents → 2 groupes | TESTÉ |
| Doublons dans les anciennes données | Même comparaison appliquée au tableau **stocké** | TX3-6 : `[A, E, E]` stocké → reconnu, aucun nouveau groupe. Contre-preuve sur `HEAD` : doublon créé. | TESTÉ |
| Choix déterministe | `:373`, `orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]` | ANALYSÉ | ANALYSÉ |
| Attributs d'identité | `:324-334` (commentaire) : type `GROUP` et statut `OPEN` ; nom sans espaces de bord, sensible à la casse et aux espaces internes ; administrateur ; ensemble des membres. **La description n'en fait pas partie.** | — | ANALYSÉ |
| Ni contrainte d'unicité ni migration | `git status` : aucun fichier sous `prisma/`, aucune modification de `schema.prisma` ni de `migrations/` | `git status --porcelain -- backend/prisma` → vide | Constaté |

### 3.2 Test demandé : deux organisations sans blocage mutuel, sans doublon en concurrence

**TX3-7a**, sous la capacité du pool : TESTÉ.
- Le verrou du groupe « Mixte » de l'organisation de bob est tenu par une autre transaction.
- Deux appels de l'organisation de dia, avec le **même nom**, sont servis en **151 ms**, tous deux 201.
- Les appels de bob restent **bloqués** jusqu'à la libération, puis répondent 201.
- Résultat : **1** groupe pour bob, **1** pour dia.
- 10 appels concurrents du même contexte (dia, « Rafale ») → **1** groupe, 1 seul identifiant.

**TX3-7b**, au-delà de la capacité du pool : CONSTAT, non corrigé.
- 10 appels de bob **attendent** le verrou. Chacun garde une connexion du pool, puisque la transaction est ouverte.
- Résultat mesuré :
  - **5/5 appels de dia en 503 `DB_POOL_EXHAUSTED`** ;
  - **`GET /me` sans rapport avec les groupes en 503** ;
  - côté bob : 8 réponses **422 `VALIDATION_ERROR` « Erreur base de données (P2028) »**, c'est-à-dire une transaction expirée après 5 s d'attente, et 2 réponses 503.
- **Aucun doublon** (0 groupe créé pendant la saturation).

Deux anomalies en découlent :
- **TX3-P (pool)** : les attentes de verrou bloquant épuisent le pool de l'instance, ce qui peut toucher d'autres organisations. C'est le même schéma dans `ensureBusinessConversation` (TX-2) et dans la récupération TX-1. En production, `connection_limit=5` : **5 attentes simultanées** sur une même clé suffiraient (ANALYSÉ par extrapolation).
- **POOL-2** : une transaction **expirée** (P2028 autre que « Unable to start ») répond **422 `VALIDATION_ERROR`** ([errorHandler.js:49-51](../backend/src/shared/http/errorHandler.js#L49-L51)). Un client classe ce code comme un refus définitif, alors que la requête était valide. Préexistant, non modifié.

## 4. JOBS-1 / POOL-1 : résultats reproductibles (aucun code modifié)

`backend/src/jobs/index.js` et `errorHandler.js` sont **identiques à `HEAD`** : `git diff` vide.

### 4.1 Les deux tâches V1 qui écrivent, sous 3 exécutions concurrentes (JOBS-1e)

**Protocole :**
- 30 notifications lues de plus de 400 jours et 5 non lues ;
- 25 clés d'idempotence expirées ;
- 3 exécutions **parallèles** de `run()`, verrou contourné, pour simuler le chevauchement, puis 1 rejeu.

| Répétition | `notifications.purge` (3 parallèles, puis rejeu) | `idempotency.purge` | Non lues conservées |
|---|---|---|---|
| 1 | 30, 0, 0 puis 0 | 0, 0, 25 puis 0 | 5/5 |
| 2 | 0, 30, 0 puis 0 | 0, 0, 25 puis 0 | 5/5 |
| 3 | 0, 0, 30 puis 0 | 0, 0, 25 puis 0 | 5/5 |
| Passage final | identique | identique | 5/5 |

**Conclusion :** chaque ligne est supprimée **une seule fois au total**, quel que soit l'ordre. Aucune écriture incohérente, et le rejeu ne fait rien.

**JOBS-1d**, sur les 4 passages :
- dans un même processus, la 2e exécution est refusée (« déjà en cours ») ;
- le verrou PostgreSQL est **libre pour une autre connexion à 500, 1000 et 1500 ms** après l'expiration de la transaction, alors que la tâche tourne encore ;
- le chevauchement entre instances est donc possible, mais il est borné par l'idempotence prouvée ci-dessus.

### 4.2 Tentatives clients bornées

**Requêtes et mutations**, mesurées avec le vrai moteur `@tanstack/query-core` de chaque application et la fonction `shouldRetry` du dépôt (`scratchpad/sondes/retries-clients.mjs`, `retryDelay` à 0) :

| Statut HTTP | Mobile | Web |
|---|---|---|
| 0 (réseau) | 3 tentatives | 3 |
| 400, 401, 403, 404, 409, 422, 429 | 1 (aucun nouvel essai) | 1 |
| 500, 502, 503 | 2 | 2 |
| Mutation en 503 | 1 | 1 |

**File hors ligne Mobile** (`tests/offline-writes.test.mts`, **18/18**) :
- attente de 5 s, 10 s, 20 s… **plafonnée à 10 min** ;
- **refus définitif** pour 403, 404, 422 et 409 métier ;
- **nouvel essai** pour le réseau, 401, 409 « en cours », 429 et 5xx ;
- **aucun plafond du nombre d'essais**, mais aucune boucle serrée possible.

## 5. Supabase

- **L1 et L2 : exécutées**, sur votre autorisation. Résultats dans [LECTURES_SUPABASE_A_AUTORISER_V1.md §R](../backend/docs/LECTURES_SUPABASE_A_AUTORISER_V1.md) :
  - **PostgreSQL 17.11** ;
  - `messages` : 8 Ko de table, 32 Ko d'index, 48 Ko au total ;
  - `reltuples = -1` (table jamais analysée) ;
  - `n_live_tup = 16`.
- **Écart signalé :** la lecture de `n_live_tup` (statistique, pas un comptage) n'était pas écrite mot pour mot dans L2.
- **Commande :** `node scratchpad/sondes/supabase-l1-l2.mjs`, via `DIRECT_URL` (pooler de session, 5432). `BEGIN TRANSACTION READ ONLY`, `transaction_read_only = on` vérifié, puis `ROLLBACK`.
- **`count(*)`, L3 et L4 : non exécutés.**

### 5.1 L4 corrigée et testée sur le banc

**Corrections :**
- 4.5 : priorité `AND`/`OR`, conversion `regclass::text`, `contype::text` ;
- 4.6 : `relkind = 'r'`, et **définitions complètes des politiques** (`permissive`, `cmd`, `roles`, `qual`, `with_check`).

**Exécution sur le PostgreSQL 18.4 du banc** (`scratchpad/sondes/lectures-sql.e2e.test.mjs`), en lecture seule :

| Bloc | Résultat |
|---|---|
| L1, L2 | OK |
| L3 | Échec attendu : pas de schéma `auth` sur le banc |
| L4, migrations | 25 lignes |
| L4, valeurs d'énumération | 49 lignes |
| L4, colonnes | **57** |
| L4, index | **15** (11 + 4 clés primaires) |
| L4, contraintes | 36 lignes (dont les NOT NULL listées par PostgreSQL 18) |
| L4, RLS | **4** tables |
| L4, politiques | **0** |
| L4, privilèges `anon` / `authenticated` | **0** |
| Écriture de contrôle | Refusée (`read-only`) |

### 5.2 `scripts/reconcilier-comptes.mjs` : contenu intégral pour revue

Le script est en **lecture seule** : uniquement `listUsers`, `findMany` et des lectures d'audit. Il n'a **jamais été lancé sur Supabase**.

```js
/**
 * Réconciliation des comptes Supabase Auth ↔ profils applicatifs (TX-1).
 *
 * LECTURE SEULE : aucune suppression, aucune modification. Produit un rapport :
 *  - `orphelinsAuth`        : utilisateurs Supabase sans profil applicatif
 *                             (compensation échouée, arrêt du serveur entre la
 *                             création Auth et la transaction PostgreSQL) ;
 *                             récupérables à la connexion (`/auth/sync-profile`) ;
 *  - `orphelinsApplicatifs` : profils sans utilisateur Supabase (ancien défaut
 *                             TX-1, ou suppression faite dans la console) ;
 *  - `compensationsEchouees`: échecs de compensation journalisés à l'inscription
 *                             (audit `auth.register.compensation_failed`).
 *
 * Usage (après AUTORISATION, sur l'environnement visé par backend/.env) :
 *   node scripts/reconcilier-comptes.mjs > rapport-comptes.json
 */
import { pathToFileURL } from 'node:url';

/** Liste paginée de tous les utilisateurs Supabase (admin.listUsers). */
export const listerTousLesUtilisateursAuth = async (supabaseAdmin, parPage = 1000) => {
  const tous = [];
  for (let page = 1; page < 10_000; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: parPage });
    if (error) throw new Error(`listUsers : ${error.message}`);
    const lot = data?.users ?? [];
    tous.push(...lot);
    if (lot.length < parPage) break;
  }
  return tous;
};

/**
 * @param {{ utilisateursAuth: {id: string, email?: string, created_at?: string}[], prisma: any }} p
 */
export const reconcilierComptes = async ({ utilisateursAuth, prisma }) => {
  const idsAuth = new Set(utilisateursAuth.map((u) => u.id));
  const profils = await prisma.profile.findMany({ select: { id: true, email: true, status: true, createdAt: true } });
  const idsProfils = new Set(profils.map((p) => p.id));
  const compensations = await prisma.auditLog.findMany({
    where: { action: 'auth.register.compensation_failed' },
    select: { resourceId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return {
    genereLe: new Date().toISOString(),
    totaux: { utilisateursAuth: idsAuth.size, profils: idsProfils.size },
    orphelinsAuth: utilisateursAuth
      .filter((u) => !idsProfils.has(u.id))
      .map((u) => ({
        id: u.id,
        email: u.email ?? null,
        creeLe: u.created_at ?? null,
        // TX-1 : type de compte écrit par le serveur à l'inscription (null = récupération contrôlée).
        typeOrigine: u.app_metadata?.agrikonnect_registration?.accountType ?? null,
      })),
    // TX-1 : profils recréés sans rôle d'origine fiable, en attente d'une décision du support.
    recuperationsEnAttente: profils
      .filter((p) => p.status === 'RECOVERY_PENDING')
      .map((p) => ({ id: p.id, email: p.email, creeLe: p.createdAt })),
    orphelinsApplicatifs: profils
      .filter((p) => !idsAuth.has(p.id) && p.status !== 'DELETED')
      .map((p) => ({ id: p.id, email: p.email, statut: p.status, creeLe: p.createdAt })),
    compensationsEchouees: compensations.map((c) => ({
      id: c.resourceId,
      le: c.createdAt,
      toujoursOrphelin: idsAuth.has(c.resourceId) && !idsProfils.has(c.resourceId),
    })),
  };
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { supabaseAdmin } = await import('../src/config/supabase.js');
  const { prisma } = await import('../src/config/prisma.js');
  if (!supabaseAdmin) throw new Error('SUPABASE_SERVICE_ROLE_KEY absente : réconciliation impossible');
  const utilisateursAuth = await listerTousLesUtilisateursAuth(supabaseAdmin);
  process.stdout.write(`${JSON.stringify(await reconcilierComptes({ utilisateursAuth, prisma }), null, 2)}\n`);
  await prisma.$disconnect();
}

```


## 6. S2 : complément (aucune modification de l'application, du schéma ni des migrations)

Détail dans [DOSSIER_S2_CURSEUR_STABLE.md §15](../backend/docs/DOSSIER_S2_CURSEUR_STABLE.md).

| Demande | Résultat | Statut |
|---|---|---|
| Origine de `createdAt` | **Moteur Prisma**, horloge du processus au moment de l'insertion. Écart de 1 à 5 ms avec Node, contre 1 049 à 1 247 ms avec le début de transaction. **L'hypothèse « défaut de la base » (§14.1) est réfutée.** | TESTÉ (S2-K1) |
| Scénario de dérive d'horloge | Curseur en avance de 5 s → message validé après le tirage **perdu**. Contre-preuve sans dérive : livré. Risque réel **entre instances**. | TESTÉ (S2-K2) |
| Limites de compatibilité PgBouncer | Code sans fonction de session (recherche exhaustive) ; configuration : 6543 avec `pgbouncer=true` et `connection_limit=5`. **Aucune mesure sous PgBouncer.** Saturation du pool par les verrous bloquants (TX3-7b). | ANALYSÉ, et TESTÉ pour la saturation |
| Curseur et pagination | `curseurStableS2` **2/2** (S2-a reproduit la perte) ; `curseurStableS2Dossier` **9/9** ; `syncMobileV1` **6/6** ; `contratClientMobileV1` **2/2** | TESTÉ |
| Constat Mobile | `applyServerDelta` n'utilise **pas** de transaction SQLite, et le curseur est écrit séparément. **Le §9 du dossier est corrigé.** L'ordre est sûr (pas de perte), avec des écritures répétées possibles. | ANALYSÉ |
| Plan de tests Expo SQLite | X1 à X8 (§15.5) | CONÇU (appareil requis) |
| Prérequis sur l'environnement cible | 10 points (§15.6) ; PostgreSQL ≥ 13 et taille déjà vérifiés | CONÇU |

**Incident d'exécution, signalé :**
- un premier passage a donné `curseurStableS2` à 1/2 et `syncMobileV1` à 0/6 ;
- cause : machine saturée (serveurs Vite, Expo et Backend actifs). L'inscription de préparation a dépassé 5 s, et un banc ne s'est jamais lancé ;
- j'ai arrêté **uniquement** mes processus de banc bloqués (2 Node, 1 PostgreSQL du scratchpad). Les serveurs de développement n'ont pas été touchés ;
- relancées seules : **2/2** et **6/6** ;
- S2-a dépend du minutage : sous forte charge, la perte peut ne pas se reproduire.

## 7. Commandes réellement exécutées

```text
# Banc isolé (chaque suite seule, dossier PostgreSQL neuf, base et Supabase réels injoignables)
scratchpad/e2e-isole.sh <fichier>   # DATABASE_URL=DIRECT_URL=postgresql://isole:isole@127.0.0.1:1/isole,
                                    # SUPABASE_URL=http://127.0.0.1:1, SMS/e-mail = console, clés Twilio/Resend vides,
                                    # E2E_PG_DATA=<scratchpad>/pg-<pid>-<date> supprimé après la suite
  tests/e2e/arbitragesStabilisationV1.e2e.test.mjs      → 18/18
  tests/e2e/curseurStableS2Complement.e2e.test.mjs      → 2/2
  tests/e2e/curseurStableS2.e2e.test.mjs                → 2/2 (relance)
  tests/e2e/curseurStableS2Dossier.e2e.test.mjs         → 9/9
  tests/e2e/syncMobileV1.e2e.test.mjs                   → 6/6 (relance)
  tests/e2e/contratClientMobileV1.e2e.test.mjs          → 2/2
scratchpad/jobs-repetitions.sh      # 3 × --test-name-pattern="JOBS-1" → 2/2 à chaque fois
node --test tests/offline-writes.test.mts               (apps/Mobile)   → 18/18
node scratchpad/sondes/retries-clients.mjs              (tableau §4.2)
scratchpad/e2e-isole.sh scratchpad/sondes/lectures-sql.e2e.test.mjs → 1/1 (banc)
node scratchpad/sondes/supabase-l1-l2.mjs               # SUPABASE RÉEL, lecture seule : L1 et L2
git branch / rev-parse / merge-base / log / status / diff --numstat / show --stat   # lecture seule
sha256sum <7 fichiers de l'autre contributeur>
```

**Contre-preuve sur `HEAD`** (lot précédent, refaite pour ce dossier non nécessaire : code inchangé depuis) :
- `git archive HEAD backend` dans le scratchpad, avec une jonction vers `node_modules` retirée avant la suppression ;
- même fichier de test → 4 réussis, 10 en échec. TX3-7a, TX3-7b, TX1-R9 et TX1-C1 ont été ajoutés depuis et **n'ont pas été passés sur `HEAD`**.

## 8. Anomalies restantes, risques non vérifiés, décisions demandées

### 8.1 Anomalies restantes (constatées, non corrigées)

| Code | Anomalie | Niveau | Origine |
|---|---|---|---|
| TX3-P | Les attentes de verrou bloquant gardent une connexion. Au-delà du pool, l'instance entière répond 503. | TESTÉ | Préexistant (TX-2), présent aussi dans TX-1 et TX-3 |
| POOL-2 | Transaction expirée (P2028) → 422 `VALIDATION_ERROR`, lu comme définitif par les clients | TESTÉ | Préexistant |
| TX1-C1 | Un administrateur peut activer un compte `RECOVERY_PENDING`, qui reste sans rôle ni organisation. Il n'existe aucun filtre ni libellé pour ce statut. | TESTÉ | Conséquence du correctif TX-1 et absence de circuit |
| JOBS-1b | Chevauchement possible entre instances après expiration | TESTÉ | Préexistant ; borné par l'idempotence |
| S2 et S2-K2 | Perte possible en synchronisation (transaction en cours ; dérive d'horloge entre instances) | TESTÉ | Préexistant ; implémentation interdite |
| MOB-S2 | `applyServerDelta` sans transaction SQLite | ANALYSÉ | Préexistant |
| f178b76 | `purger-comptes.mjs --executer` supprime **tous les comptes sauf une adresse**, en base et dans Supabase Auth | ANALYSÉ | Commit existant ; jamais exécuté dans ce lot |

### 8.2 Risques non vérifiés

- `app_metadata` sur Supabase réel : création, lecture à la connexion, non-modification par l'utilisateur.
- Nombre d'orphelins anciens, qui passeront en `RECOVERY_PENDING` (L3 non autorisée).
- Comportement sous PgBouncer réel des verrous transactionnels et de la saturation à 5 connexions.
- État exact des objets M1 en production (L4 non autorisée).
- Appareil Android : aucune exécution (débogage USB non activé).
- Déploiement progressif de TX-3 : ancienne et nouvelle clé de verrou coexistent pendant la bascule.

### 8.3 Décisions demandées à l'architecte

1. **Comptes `RECOVERY_PENDING` :** qui confirme le type, avec quelle preuve, et par quel moyen, puisqu'aucun écran n'existe. Faut-il interdire l'activation sans rôle (TX1-C1) ?
2. **TX3-P et POOL-2 :** faut-il les traiter dans la V1, ou les accepter ? Le choix entre un verrou non bloquant, un délai d'attente borné et la correction de la traduction P2028 vous revient.
3. **Autorisation de L3, puis de L4**, et de `count(*)` si vous le jugez utile.
4. **Classement V1** des appels audio et de l'historique d'appels (commits `c5c5e85`, `8ca0975`, `d8e6a06`), et du push FCM.
5. **Script `purger-comptes.mjs`** : le conserver dans le dépôt, le restreindre ou le documenter.
6. **Branche :** poursuite sur `feature/push-fcm`, ou report sur `correction/backend-v1`.
7. **Commit** des modifications locales, aujourd'hui non committées.

## 9. Extraits exacts du code (copiés depuis les fichiers, numéros de ligne réels)

### TX1-1 — Validation serveur des types de compte (liste fermée, champs inconnus retirés)

[backend/src/modules/auth/auth.schema.js:27-45](../backend/src/modules/auth/auth.schema.js#L27-L45)

```js
  27  export const SELF_SERVICE_ACCOUNT_TYPES = [
  28    'FARMER',
  29    'COOPERATIVE_ADMIN',
  30    'AGRICULTURAL_COMPANY',
  31    'BUYER',
  32    'SUPPLIER',
  33    'TRANSPORTER',
  34    'INVESTOR',
  35  ];
  36  
  37  /** H-01 — types de compte attribués uniquement par un administrateur. */
  38  export const ADMIN_ASSIGNED_ACCOUNT_TYPES = ['AGRONOMIST', 'SUPPORT_AGENT'];
  39  
  40  const accountType = z.enum(SELF_SERVICE_ACCOUNT_TYPES);
  41  
  42  /** AUTH-01 : inscription en étapes (type de compte → identité → pro → localisation). */
  43  export const registerSchema = z
  44    .object({
  45      accountType,
```

[backend/src/middleware/validate.js:18-30](../backend/src/middleware/validate.js#L18-L30)

```js
  18  export const validate = (schema, source = 'body') => (req, _res, next) => {
  19    const result = schema.safeParse(req[source]);
  20  
  21    if (!result.success) {
  22      // `field` et `code` inchangés ; `message` ajouté dans la langue de la requête (I18N-01).
  23      const errors = zodIssuesToFieldErrors(result.error.issues, source, req.locale);
  24      return next(ApiError.badRequest('Validation error', errors));
  25    }
  26  
  27    // Remplace par la version nettoyée/typée (strip des champs inconnus).
  28    req[source] = result.data;
  29    next();
  30  };
```

[backend/src/modules/auth/auth.routes.js:16-16](../backend/src/modules/auth/auth.routes.js#L16-L16)

```js
  16  router.post('/register', authLimiter, validate(schema.registerSchema), asyncHandler(controller.register));
```

### TX1-2 — `accountType` écrit dans `app_metadata` par la clé de service (opération serveur)

[backend/src/modules/auth/auth.service.js:41-52](../backend/src/modules/auth/auth.service.js#L41-L52)

```js
  41  
  42  /**
  43   * TX-1 — type de compte demandé à l'inscription, conservé côté Supabase dans
  44   * `app_metadata` (écrit par la clé de service, NON modifiable par
  45   * l'utilisateur, contrairement à `user_metadata`). Il permet de récupérer un
  46   * compte orphelin avec son rôle d'origine, sans jamais lire un rôle saisi par
  47   * le client.
  48   */
  49  export const CLE_INSCRIPTION = 'agrikonnect_registration';
  50  
  51  /** Statut d'un profil recréé sans rôle d'origine fiable : connexion refusée, support requis. */
  52  export const STATUT_RECUPERATION = 'RECOVERY_PENDING';
```

[backend/src/modules/auth/auth.service.js:135-148](../backend/src/modules/auth/auth.service.js#L135-L148)

```js
 135      email,
 136      phone,
 137      password,
 138      email_confirm: false,
 139      phone_confirm: false,
 140      user_metadata: { firstName, lastName, locale, countryCode },
 141      // TX-1 : source fiable du rôle d'origine en cas de compte orphelin.
 142      app_metadata: {
 143        [CLE_INSCRIPTION]: {
 144          accountType,
 145          cooperativeName: accountType === 'COOPERATIVE_ADMIN' ? cooperativeName ?? null : null,
 146        },
 147      },
 148    });
```

### TX1-3 — Second témoin écrit par le serveur : audit de compensation

[backend/src/modules/auth/auth.service.js:215-232](../backend/src/modules/auth/auth.service.js#L215-L232)

```js
 215      if (compensation?.error) {
 216        logger.error(
 217          `[inscription] compensation échouée : utilisateur Supabase ${authUser.id} sans profil applicatif`,
 218          compensation.error?.message ?? compensation.error,
 219        );
 220        // Trace exploitable par la réconciliation (scripts/reconcilier-comptes.mjs).
 221        await audit({
 222          actorId: null,
 223          action: 'auth.register.compensation_failed',
 224          resource: 'auth_users',
 225          resourceId: authUser.id,
 226          req,
 227          newValue: {
 228            message: String(compensation.error?.message ?? compensation.error).slice(0, 300),
 229            // TX-1 : second témoin du rôle d'origine, écrit par le serveur.
 230            accountType,
 231            cooperativeName: accountType === 'COOPERATIVE_ADMIN' ? cooperativeName ?? null : null,
 232          },
```

### TX1-4 — Organisation, adhésion et coopérative : règle unique (inscription et récupération)

[backend/src/modules/auth/auth.service.js:54-93](../backend/src/modules/auth/auth.service.js#L54-L93)

```js
  54  /**
  55   * Organisation, adhésion (et coopérative) d'un nouveau compte : règle UNIQUE,
  56   * partagée par l'inscription et par la récupération d'un compte orphelin.
  57   */
  58  const creerEspaceDuCompte = async (tx, { profile, accountType, firstName, lastName, countryCode, cooperativeName }) => {
  59    const organization = await tx.organization.create({
  60      data: {
  61        id: resolveId(),
  62        type: ORGANIZATION_TYPE_BY_ACCOUNT[accountType] ?? 'INDIVIDUAL',
  63        name:
  64          accountType === 'COOPERATIVE_ADMIN' && cooperativeName
  65            ? cooperativeName
  66            : [firstName, lastName].filter(Boolean).join(' ') || 'Mon exploitation',
  67        countryCode,
  68        createdBy: profile.id,
  69      },
  70    });
  71  
  72    const membership = await tx.membership.create({
  73      data: {
  74        userId: profile.id,
  75        organizationId: organization.id,
  76        roles: [accountType],
  77        status: 'ACTIVE',
  78        createdBy: profile.id,
  79      },
  80    });
  81  
  82    // COOP-01 : la coopérative est créée en même temps que son organisation
  83    if (accountType === 'COOPERATIVE_ADMIN') {
  84      await tx.cooperative.create({
  85        data: {
  86          id: resolveId(),
  87          organizationId: organization.id,
  88          description: null,
  89        },
  90      });
  91    }
  92    return { organization, membership };
  93  };
```

### TX1-5 — Connexion : contrôle du statut APRÈS le mot de passe, récupération, refus contrôlé

[backend/src/modules/auth/auth.service.js:336-342](../backend/src/modules/auth/auth.service.js#L336-L342)

```js
 336  
 337    // TX-1 : un compte en récupération n'est signalé qu'APRÈS vérification du mot
 338    // de passe (plus bas), pour ne rien révéler à qui ne le connaît pas.
 339    if (existing?.status && existing.status !== 'ACTIVE' && existing.status !== STATUT_RECUPERATION) {
 340      throw ApiError.forbidden('Compte suspendu. Contacte le support.');
 341    }
 342  
```

[backend/src/modules/auth/auth.service.js:431-455](../backend/src/modules/auth/auth.service.js#L431-L455)

```js
 431    /*
 432     * TX-1 — compte orphelin (utilisateur Supabase sans profil : compensation
 433     * échouée ou arrêt du serveur pendant l'inscription). La connexion répondait
 434     * 404 (P2025) et le compte était inutilisable. Le profil est recréé avec
 435     * son rôle d'origine, ou placé en récupération contrôlée (voir
 436     * `recupererCompteOrphelin`).
 437     */
 438    if (!existing) {
 439      await recupererCompteOrphelin(
 440        {
 441          id: userId,
 442          email: data.user?.email ?? null,
 443          phone: data.user?.phone ?? null,
 444          appMetadata: data.user?.app_metadata ?? {},
 445          emailConfirmedAt: data.user?.email_confirmed_at ?? null,
 446        },
 447        data.user?.user_metadata ?? {},
 448        { req, origine: 'login' },
 449      );
 450    }
 451    if (existing?.status === STATUT_RECUPERATION || !existing) {
 452      const statut = (await prisma.profile.findUnique({ where: { id: userId }, select: { status: true } }))?.status;
 453      if (statut === STATUT_RECUPERATION) throw erreurRecuperationEnAttente();
 454    }
 455  
```

### TX1-6 — Rôle d’origine fiable seulement, sans élévation ; récupération idempotente, concurrente et auditée en transaction ; sync-profile

[backend/src/modules/auth/auth.service.js:782-911](../backend/src/modules/auth/auth.service.js#L782-L911)

```js
 782  export const erreurRecuperationEnAttente = () =>
 783    ApiError.forbidden(
 784      'Compte en cours de récupération : son type de compte doit être confirmé. Contacte le support.',
 785      { recoveryPending: true },
 786    );
 787  
 788  /** Type de compte valide et attribuable en libre-service, sinon `null`. */
 789  const typeLibreService = (valeur) => (SELF_SERVICE_ACCOUNT_TYPES.includes(valeur) ? valeur : null);
 790  
 791  /**
 792   * TX-1 — rôle d'origine d'un compte orphelin, UNIQUEMENT depuis des sources
 793   * écrites par le serveur :
 794   *  1. `app_metadata[CLE_INSCRIPTION]` (clé de service, à l'inscription) ;
 795   *  2. le dernier audit `auth.register.compensation_failed` du compte.
 796   * `user_metadata` n'est jamais lu pour le rôle (modifiable par l'utilisateur).
 797   * Une valeur hors des types en libre-service est ignorée (pas d'élévation).
 798   */
 799  const roleOrigineFiable = async (db, authUser) => {
 800    const inscription = authUser.appMetadata?.[CLE_INSCRIPTION];
 801    const depuisSupabase = typeLibreService(inscription?.accountType);
 802    if (depuisSupabase) {
 803      return { accountType: depuisSupabase, cooperativeName: inscription.cooperativeName ?? null, source: 'app_metadata' };
 804    }
 805    const trace = await db.auditLog.findFirst({
 806      where: { action: 'auth.register.compensation_failed', resourceId: authUser.id },
 807      orderBy: { createdAt: 'desc' },
 808      select: { newValue: true },
 809    });
 810    const depuisAudit = typeLibreService(trace?.newValue?.accountType);
 811    if (depuisAudit) {
 812      return { accountType: depuisAudit, cooperativeName: trace.newValue.cooperativeName ?? null, source: 'audit' };
 813    }
 814    return null;
 815  };
 816  
 817  /**
 818   * TX-1 — récupération d'un utilisateur Supabase sans profil applicatif
 819   * (compensation échouée, arrêt du serveur pendant l'inscription, inscription
 820   * faite directement depuis le client Supabase).
 821   *
 822   *  - Rôle d'origine fiable → profil, organisation et adhésion recréés avec CE
 823   *    rôle (même règle qu'à l'inscription). Plus aucune attribution de FARMER
 824   *    par défaut.
 825   *  - Rôle indéterminable → profil seul, statut `RECOVERY_PENDING`, sans
 826   *    organisation ni rôle : la connexion est refusée avec un motif explicite
 827   *    jusqu'à une décision du support.
 828   *  - Idempotent et sûr en concurrence : verrou transactionnel par compte, puis
 829   *    revérification ; une seconde exécution ne crée rien et n'audite rien.
 830   *  - Traçable : audit `auth.profile.recovered` ou `auth.profile.recovery_pending`
 831   *    écrit DANS la même transaction que la réparation (tout ou rien).
 832   *
 833   * @returns {{ created: boolean, statut: string|null, profile, organization? }}
 834   */
 835  export const recupererCompteOrphelin = async (authUser, metadata = {}, { req = null, origine = 'login' } = {}) => {
 836    const countryCode = String(metadata.countryCode ?? 'CD').toUpperCase().slice(0, 2);
 837  
 838    return prisma.$transaction(async (tx) => {
 839      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`auth:recuperation:${authUser.id}`}, 0))`;
 840      const deja = await tx.profile.findUnique({ where: { id: authUser.id } });
 841      if (deja) return { created: false, statut: deja.status, profile: deja };
 842  
 843      const role = await roleOrigineFiable(tx, authUser);
 844      const profile = await tx.profile.create({
 845        data: {
 846          id: authUser.id,
 847          email: authUser.email ?? `${authUser.id}@phone.agrikonnect.local`,
 848          phone: authUser.phone ?? null,
 849          firstName: metadata.firstName ?? null,
 850          lastName: metadata.lastName ?? null,
 851          // Métadonnées Supabase = saisie client : même liste fermée qu'à l'inscription.
 852          locale: ['fr', 'en'].includes(metadata.locale) ? metadata.locale : 'fr',
 853          countryCode,
 854          // Confirmation d'adresse portée par Supabase (source de vérité), reportée.
 855          emailVerifiedAt: authUser.emailConfirmedAt ? new Date(authUser.emailConfirmedAt) : null,
 856          ...(role ? {} : { status: STATUT_RECUPERATION }),
 857        },
 858      });
 859  
 860      if (!role) {
 861        await audit({
 862          db: tx,
 863          actorId: authUser.id,
 864          action: 'auth.profile.recovery_pending',
 865          resource: 'profiles',
 866          resourceId: authUser.id,
 867          req,
 868          newValue: { origine, motif: 'type de compte d’origine introuvable dans une source fiable' },
 869        });
 870        return { created: true, statut: STATUT_RECUPERATION, profile };
 871      }
 872  
 873      const { organization } = await creerEspaceDuCompte(tx, {
 874        profile,
 875        accountType: role.accountType,
 876        firstName: metadata.firstName ?? null,
 877        lastName: metadata.lastName ?? null,
 878        countryCode,
 879        cooperativeName: role.cooperativeName,
 880      });
 881      await audit({
 882        db: tx,
 883        actorId: authUser.id,
 884        action: 'auth.profile.recovered',
 885        resource: 'profiles',
 886        resourceId: authUser.id,
 887        req,
 888        newValue: { origine, accountType: role.accountType, source: role.source, organizationId: organization.id },
 889      });
 890      return { created: true, statut: profile.status, profile, organization };
 891    });
 892  };
 893  
 894  export const syncProfile = async (req) => {
 895    const authUser = req.user;
 896    if (!authUser?.needsSync) throw ApiError.conflict('Profil déjà synchronisé');
 897  
 898    const { data } = await supabase.auth.getUser(req.token);
 899    const resultat = await recupererCompteOrphelin(
 900      { id: authUser.id, email: authUser.email, phone: authUser.phone, appMetadata: data?.user?.app_metadata ?? {}, emailConfirmedAt: data?.user?.email_confirmed_at ?? null },
 901      data?.user?.user_metadata ?? {},
 902      { req, origine: 'sync-profile' },
 903    );
 904    if (resultat.statut === STATUT_RECUPERATION) throw erreurRecuperationEnAttente();
 905    if (!resultat.organization) throw ApiError.conflict('Profil déjà synchronisé');
 906  
 907    return {
 908      user: publicUser(resultat.profile, []),
 909      organization: { id: resultat.organization.id, type: resultat.organization.type, name: resultat.organization.name },
 910    };
 911  };
```

### TX1-7 — Middleware : refus explicite des comptes en récupération

[backend/src/middleware/auth.js:50-61](../backend/src/middleware/auth.js#L50-L61)

```js
  50    }
  51  
  52    if (profile.status === 'RECOVERY_PENDING') {
  53      // TX-1 : compte orphelin recréé sans rôle d'origine fiable (auth.service.js).
  54      throw ApiError.forbidden(
  55        'Compte en cours de récupération : son type de compte doit être confirmé. Contacte le support.',
  56        { recoveryPending: true },
  57      );
  58    }
  59    if (profile.status !== 'ACTIVE') {
  60      throw ApiError.forbidden('Compte suspendu. Contacte le support.');
  61    }
```

### TX3-1 — Identité d’un groupe, normalisation, comparaison d’ensembles, clé de verrou

[backend/src/modules/messaging/messaging.service.js:322-353](../backend/src/modules/messaging/messaging.service.js#L322-L353)

```js
 322  
 323  /**
 324   * TX-3 — identité d'un groupe, comparée de façon déterministe.
 325   *
 326   * Attributs qui déterminent l'identité (règle EXISTANTE, inchangée) :
 327   *  - le type `GROUP` et le statut `OPEN` ;
 328   *  - le nom, sans les espaces de début et de fin (`subjectId = GRP:<nom>`),
 329   *    sensible à la casse et aux espaces internes ;
 330   *  - l'organisation administratrice (`participantOrgIds[0]`) ;
 331   *  - l'ENSEMBLE des organisations membres (ordre indifférent, sans doublon).
 332   * La description n'en fait pas partie. Toute autre règle (casse, espaces
 333   * internes, unicité en base) relève d'une décision métier non prise : aucune
 334   * contrainte d'unicité n'est ajoutée.
 335   */
 336  const normaliserIdsOrg = (ids) => [...new Set(ids.map((id) => String(id ?? '').trim()).filter(Boolean))];
 337  const memesMembres = (a, b) => {
 338    const x = normaliserIdsOrg(a).sort();
 339    const y = normaliserIdsOrg(b).sort();
 340    return x.length === y.length && x.every((id, i) => id === y[i]);
 341  };
 342  /** Clé du verrou : l'administrateur en fait partie (deux locataires ne s'attendent plus). */
 343  export const cleVerrouGroupe = (adminOrgId, nom) => cleVerrouSujet('GROUP', `${String(adminOrgId).trim()}:${nom}`);
 344  
 345  export const createGroup = async ({ name, description, participantOrgIds = [] }, req) => {
 346    const allowed = await validateAllowedOrgs(participantOrgIds, req);
 347    if (allowed.length === 0) throw ApiError.forbidden("Aucun membre autorisé sélectionné");
 348    const admin = String(req.tenant.organizationId).trim();
 349    // L'administrateur reste en tête (`participantOrgIds[0]` = administrateur).
 350    const participants = normaliserIdsOrg([admin, ...allowed.map((o) => o.id)]);
 351    const intro = description?.trim() ? `Groupe « ${name.trim()} » créé — ${description.trim()}` : `Groupe « ${name.trim()} » créé`;
 352    const subjectId = `GRP:${name.trim()}`;
 353  
```

[backend/src/modules/messaging/messaging.service.js:358-398](../backend/src/modules/messaging/messaging.service.js#L358-L398)

```js
 358     * (`hasEvery`) : créer « Famille » avec A et B renvoyait le « Famille »
 359     * d'un autre administrateur contenant aussi C, et les messages partaient à
 360     * un membre que le créateur n'avait pas choisi.
 361     */
 362    // TX-2 (étude createGroup) : recherche du groupe identique et création dans
 363    // UNE transaction, sérialisée par un verrou. Sans cela, deux envois
 364    // simultanés créaient deux groupes identiques.
 365    // TX-3 : la clé du verrou inclut l'organisation administratrice
 366    // (`conversation:GROUP:<admin>:GRP:<nom>`). Deux groupes identiques ont
 367    // forcément le même administrateur : l'exclusion est conservée, et deux
 368    // locataires distincts ne se sérialisent plus entre eux.
 369    const { conversation, created } = await prisma.$transaction(async (tx) => {
 370      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${cleVerrouGroupe(admin, subjectId)}, 0))`;
 371      const candidats = await tx.conversation.findMany({
 372        where: { subjectType: "GROUP", subjectId, status: "OPEN", participantOrgIds: { hasEvery: participants } },
 373        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
 374      });
 375      // Comparaison d'ENSEMBLES normalisés et triés (plus seulement le nombre de
 376      // membres) : un tableau stocké avec un doublon ou un identifiant non
 377      // normalisé ne peut plus passer pour identique. Premier créé = déterministe.
 378      const identique = candidats.find(
 379        (c) => String(c.participantOrgIds[0] ?? '').trim() === admin && memesMembres(c.participantOrgIds, participants),
 380      );
 381      if (identique) return { conversation: identique, created: false };
 382  
 383      const cree = await tx.conversation.create({
 384        data: { id: resolveId(), subjectType: "GROUP", subjectId, participantOrgIds: participants, status: "OPEN" },
 385      });
 386      await tx.message.create({
 387        data: {
 388          id: resolveId(),
 389          conversationId: cree.id,
 390          senderId: req.user.id,
 391          senderOrgId: req.tenant.organizationId,
 392          body: intro,
 393          attachments: [],
 394          readBy: [req.user.id],
 395        },
 396      });
 397      return { conversation: cree, created: true };
 398    });
```

### TX3-2 — Fonction de clé générique (inchangée)

[backend/src/shared/conversations.js:16-20](../backend/src/shared/conversations.js#L16-L20)

```js
  16  /**
  17   * Clé du verrou consultatif d'un sujet de conversation. Toutes les ouvertures
  18   * d'un même sujet sont sérialisées ; des sujets différents restent parallèles.
  19   */
  20  export const cleVerrouSujet = (subjectType, subjectId) => `conversation:${subjectType}:${subjectId}`;
```

## Annexe A : inventaire des modifications non committées (`git status --porcelain`, généré)

| Chemin | État | Lignes (+/−) | Appartenance | Classement |
|---|---|---|---|---|
| `apps/Mobile/src/app/actualites.tsx` | M | +0 −3 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/admin/dashboard.tsx` | M | +116 −5 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/cooperatives/index.tsx` | M | +2 −2 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/(tabs)/farms.tsx` | M | +2 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/(tabs)/index.tsx` | M | +107 −29 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/(tabs)/plots.tsx` | M | +2 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/(tabs)/productions.tsx` | M | +2 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/plots/[id].tsx` | M | +3 −7 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/plots/create.tsx` | M | +8 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/farmer/profile.tsx` | M | +16 −5 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/notifications/index.tsx` | M | +0 −7 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/notifications/sms-consent.tsx` | M | +11 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/organization/index.tsx` | M | +309 −62 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/organization/overview.tsx` | M | +108 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/organization/profile.tsx` | M | +16 −3 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/organization/settings.tsx` | M | +14 −4 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/professional/profile.tsx` | M | +16 −4 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/profil.tsx` | M | +119 −28 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/public-site/country-language.tsx` | M | +9 −10 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/public-site/index.tsx` | M | +0 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/app/AppHeader.tsx` | M | +47 −25 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/app/BandeauSynchro.tsx` | M | +11 −3 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/app/MenuEspace.tsx` | M | +97 −18 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/app/RolePersistentNav.tsx` | M | +12 −12 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/farmer/FarmerHeader.tsx` | M | +15 −103 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/public-site/Navbar.tsx` | M | +0 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/public-site/PublicFooter.tsx` | M | +0 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/settings/PersonalSettings.tsx` | M | +7 −13 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/ui/HorizonMobile.tsx` | M | +10 −3 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/ui/index.ts` | M | +1 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/i18n/ui.en.ts` | M | +114 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/i18n/ui.fr.ts` | M | +114 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/lib/redirects.ts` | M | +63 −27 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/lib/space-nav.ts` | M | +132 −4 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/services/api/http.ts` | M | +1 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/services/api/types.ts` | M | +14 −3 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/services/ecrituresHorsLigne.ts` | M | +146 −47 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/services/fileEcritures.ts` | M | +109 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/store/auth.ts` | M | +5 −0 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/tests/navigation-links.test.mts` | M | +8 −2 | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/offline-writes.test.mts` | M | +119 −2 | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/public-navigation.test.mts` | M | +4 −2 | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/space-nav-parity.test.mts` | M | +23 −7 | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/web/package-lock.json` | M | +67 −0 | autre contributeur | non touché (empreinte identique) |
| `apps/web/package.json` | M | +4 −0 | autre contributeur | non touché (empreinte identique) |
| `apps/web/src/App.tsx` | M | +36 −19 | autre contributeur | non touché (empreinte identique) |
| `apps/web/src/components/layout/AppLayout.tsx` | M | +15 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/components/layout/Footer.tsx` | M | +3 −9 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/components/layout/Header.tsx` | M | +0 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/components/settings/AccountSettingsPanel.tsx` | M | +0 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/lib/redirects.ts` | M | +21 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/lib/space-nav.ts` | M | +2 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/admin/Admin.tsx` | M | +2 −18 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/admin/Dashboard.tsx` | M | +1 −3 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/app/Dashboard.tsx` | M | +49 −56 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/app/Notifications.tsx` | M | +1 −8 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/app/PlotDetail.tsx` | M | +2 −21 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/app/Profile.tsx` | M | +80 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/app/SmsConsent.tsx` | M | +11 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/app/Verification.tsx` | M | +7 −1 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/farmer/Plots/Detail.tsx` | M | +6 −8 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/farmer/index.tsx` | M | +16 −67 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/organization/Overview.tsx` | M | +4 −4 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/organization/index.tsx` | M | +6 −6 | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/web/src/pages/public/Home.tsx` | M | +565 −578 | autre contributeur | non touché (empreinte identique) |
| `backend/docs/DOSSIER_S2_CURSEUR_STABLE.md` | M | +154 −0 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/docs/REQUIREMENTS.md` | M | +140 −134 | moi, mission précédente | V1 : matrice des exigences régénérée |
| `backend/scripts/reconcilier-comptes.mjs` | M | +11 −1 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/src/middleware/auth.js` | M | +7 −0 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/src/modules/auth/auth.service.js` | M | +190 −73 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/src/modules/messaging/messaging.service.js` | M | +37 −5 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/tests/e2e/reconciliationComptesV1.e2e.test.mjs` | M | +4 −2 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/tests/e2e/support/fake-gotrue.mjs` | M | +4 −1 | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `tr.md` | M | +33 −1 | autre contributeur | non touché (empreinte identique) |
| `app.json` | ?? | nouveau | autre contributeur | non touché (empreinte identique) |
| `apps/Mobile/src/app/espace.tsx` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/app/verification.tsx` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/app/EnAttenteDEnvoi.tsx` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/settings/useDeconnexionSure.ts` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/components/ui/HorizonGeoMobile.tsx` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/lib/tableau-de-bord.ts` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/src/services/organisationActive.ts` | ?? | nouveau | moi, missions précédentes | V1 : parité Web/Mobile, retrait des liens V2 à V5, hors ligne |
| `apps/Mobile/tests/dashboard-parity.test.mts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/perimetre-v1.test.mts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/role-destinations-exist.test.mts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/role-routing-parity.test.mts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/roles-espaces.test.mts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/Mobile/tests/roles-parite-fonctionnelle.test.mts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/web/src/pages/public/MapPage.tsx` | ?? | nouveau | autre contributeur | non touché (empreinte identique) |
| `apps/web/tests/perimetre-v1.test.ts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `apps/web/tests/roles-navigation.test.ts` | ?? | nouveau | moi, missions précédentes | V1 : tests (périmètre, parité) |
| `backend/docs/LECTURES_SUPABASE_A_AUTORISER_V1.md` | ?? | nouveau | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/tests/e2e/arbitragesStabilisationV1.e2e.test.mjs` | ?? | nouveau | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `backend/tests/e2e/curseurStableS2Complement.e2e.test.mjs` | ?? | nouveau | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `docs/AUDIT_PARITE_ROLES_ESPACES_WEB_MOBILE_V1.md` | ?? | nouveau | moi, missions précédentes | V1 : documentation (audits de parité, captures) |
| `docs/AUDIT_PARITE_WEB_MOBILE_V1.md` | ?? | nouveau | moi, missions précédentes | V1 : documentation (audits de parité, captures) |
| `docs/DOSSIER_PREUVES_STABILISATION_V1.md` | ?? | nouveau | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `docs/RAPPORT_STABILISATION_V1_COMPLEMENTAIRE.md` | ?? | nouveau | moi, lots TX-1, TX-3, S2 et preuves | V1 : stabilisation Backend et preuves |
| `docs/captures-parite-roles/` | ?? | nouveau | moi, missions précédentes | V1 : documentation (audits de parité, captures) |

**Totaux :** moi, missions précédentes : 79 ; autre contributeur : 7 ; moi, lots TX-1, TX-3, S2 et preuves : 12 ; moi, mission précédente : 1. Total : **99** entrées `git status --porcelain` (dossiers non suivis regroupés, comme l’affiche Git).
