# CADRAGE TECHNIQUE — ENVIRONNEMENT DE PRÉPRODUCTION ISOLÉ POUR CA7 (PHASE 2 V1)

| Élément | Valeur |
|---|---|
| Nature | Cadrage **documentaire, en lecture seule** |
| Date | 2026-12-03 |
| Branche / HEAD au cadrage | `main` / `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| Décisions d'entrée | D-CA7-3 (préprod distincte obligatoire), D-CA7-4 (i), D-CA7-5 (α), SMS : `SMS_PROVIDER` inchangé, `/auth/send-otp` et `/auth/verify-phone` interdits pendant CA7 |
| Documents liés | `docs/CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md`, `docs/RAPPORT_CONTROLE_FINAL_PREREQUIS_CA7_PHASE2.md` (constats F1, F2, F3, S0) |
| Statut Phase 2 V1 | **OUVERTE, NON VALIDÉE** : l'environnement isolé n'est pas démontré et CA7 n'a été ni exécutée ni acceptée |

> **Ce document n'autorise rien.** Il ne crée, ne configure, ne déploie et ne migre rien. Il ne crée aucun compte ni aucune demande et ne lance pas CA7. Chaque étape future fait l'objet d'une autorisation distincte (§14). Aucun secret n'a été lu ni recopié ici : les fichiers `.env` locaux n'ont pas été ouverts et seuls les **noms** de variables sont cités.

---

## Méthode et sources (lecture seule)

| Source | Ce qui en est retenu |
|---|---|
| `render.yaml` | 2 services : `agrikonnect-api` (web node, plan `free`, `frankfurt`, branche `main`, `autoDeploy: false`, `rootDir: backend`, `healthCheckPath: /api/v1/health`) et `agrikonnectweb` (web `runtime: static`, `rootDir: apps/web`, `npm ci && npm run build`, `dist`). En-tête : « tant que l'API pointe vers la base de production ». La CSP du site cite explicitement `https://agrikonnect-api.onrender.com`. |
| `backend/src/config/env.js` | 101 variables ; `import 'dotenv/config'` ; garde-fous de production (`SETTINGS_SECRET_KEY`, `MFA_ENCRYPTION_KEY`, `CORS_ORIGIN` sans `*`, `PUBLIC_WEB_URL` valide, cohérence messagerie). Buckets par défaut : `media`, `private-documents`, `geospatial-imports`. |
| `backend/prisma/migrations/` | 30 migrations ; RLS (`ENABLE ROW LEVEL SECURITY`) dans 7 fichiers ; **0** création de `storage.buckets` ; **0** référence à `auth.users`. Pas de répertoire `supabase/`. |
| `backend/scripts/check-migrations.mjs` + `.github/workflows/backend-migrations.yml` | Rejoue la chaîne sur une base vierge via `pg`. Le script n'utilise pas `prisma migrate deploy`, qui selon son commentaire « relit backend/.env, dont DATABASE_URL l'emporte sur la variable d'environnement passée ». |
| `backend/prisma/seed.js` | Idempotent, **données de référence publiques uniquement** (pays, provinces, cultures, unités, jeux de données) ; aucun compte. |
| `backend/scripts/init-super-admin.mjs` | Script d'amorçage SUPER_ADMIN **hors `package.json`**. Adresse e-mail **codée en dur** (non reproduite ici). Mot de passe lu dans `SUPER_ADMIN_PASSWORD`. Crée l'utilisateur Auth avec `email_confirm: true`, une organisation-tenant et une adhésion `roles: ['SUPER_ADMIN']`. |
| `backend/scripts/purger-comptes.mjs` | Purge **tous** les comptes sauf un ; simulation par défaut, `--executer` pour écrire. **Inadapté au nettoyage ciblé CA7** (voir §10). |
| `backend/src/modules/auth/*` | `/auth/register` exige e-mail **et** téléphone. Appelle `admin.createUser` (`email_confirm:false`), puis `auth.resend({type:'signup'})` : l'e-mail part par le SMTP **Supabase**, avec une redirection bâtie sur `PUBLIC_WEB_URL`. Connexion refusée (403 `email_not_confirmed`) tant que l'e-mail n'est pas confirmé. |
| `apps/web/src/lib/config.ts`, `apps/web/src/lib/sentry.ts` | Repli sur `localhost` ; **aucune garde de build** sur l'URL d'API. Sentry Web : `environment: import.meta.env.MODE` (= `production` pour tout build Vite). |
| `apps/Mobile/app.config.ts`, `eas.json`, `apps/Mobile/src/lib/sentry.ts` | `verifierUrlApiDistribuee` (l. 44-60) fait échouer un build preview/production sans URL **https**, mais ne vérifie pas **quel** hôte. `GOOGLE_SERVICES_JSON` est lu l. 137. Sentry Mobile : `environment` = `'production'` hors `__DEV__`. Profil `preview` : APK, distribution interne, `EXPO_PUBLIC_PUSH=true`, `EXPO_PUBLIC_NATIVE_CALLS=true`, `EXPO_PUBLIC_REALTIME_ENABLED=false`. |

---

## 1. Architecture cible et schéma

### 1.1 Principe

Deux chaînes **entièrement disjointes** :

- la **production** existante, qui reste inchangée ;
- une **préproduction CA7** neuve.

Elles ne partagent aucune base, aucun projet Supabase, aucun bucket, aucune clé, aucune URL et aucun projet Sentry. **Seul le code source est commun** : même dépôt et même commit, déployé sur des services distincts.

### 1.2 Schéma des flux (préproduction)

```
                        ┌──────────────────────────── PRÉPRODUCTION CA7 (cible) ────────────────────────────┐
                        │                                                                                     │
 Navigateur testeur ──► │  Web préprod (Render static, ex. « agrikonnectweb-preprod »)                        │
 (ADM-1, ADM-2, PRD-E,  │    VITE_API_BASE_URL = https://<api-preprod>/api/v1   (figé au build)               │
  PRD-T)                │    CSP connect-src = <api-preprod> + <ref-preprod>.supabase.co                      │
                        │          │ HTTPS (JWT Supabase préprod + X-Organization-Id)                          │
 APK EAS « preview » ─► │          ▼                                                                          │
 (ADM-2 C3/C4, PRD-*)   │  API préprod (Render web node, ex. « agrikonnect-api-preprod »)                     │
  EXPO_PUBLIC_API_      │    NODE_ENV=production · SENTRY_ENVIRONMENT=preprod · autoDeploy=false              │
  BASE_URL=<api-preprod>│    EMAIL_PROVIDER=console (journal Render préprod)   SMS_PROVIDER : inchangé*        │
                        │          │                    │                         │                           │
                        │          ▼                    ▼                         ▼                           │
                        │  PostgreSQL préprod     Supabase Auth préprod     Supabase Storage préprod          │
                        │  (projet Supabase       (« Confirm email » ON ;   (media, private-documents,        │
                        │   <ref-preprod>,         SMTP Supabase → boîtes    geospatial-imports — créés à     │
                        │   30 migrations + RLS)   d'équipe autorisées)      part, aucun objet de prod)       │
                        │                                │                                                    │
                        │                                └──► e-mail de confirmation (lien → Web préprod)     │
                        │                                     vers boîtes D-CA7-5 (α) uniquement              │
                        │  Sentry : projet/DSN préprod distinct OU DSN vide (désactivé)                       │
                        └─────────────────────────────────────────────────────────────────────────────────────┘
                                   ✕ aucun flux ✕
                        ┌──────────────────────────── PRODUCTION (inchangée) ─────────────────────────────────┐
                        │  agrikonnectweb.onrender.com ─► agrikonnect-api.onrender.com ─► Supabase prod       │
                        └─────────────────────────────────────────────────────────────────────────────────────┘
 * SMS : aucune route SMS n'est appelée pendant CA7 (/auth/send-otp et /auth/verify-phone interdits ;
   /auth/register n'envoie pas de SMS — constat S0).
```

Les noms de services et d'hôtes ci-dessus sont des **propositions** (décision D-ENV-1, §13).

---

## 2. Comparaison état actuel / état cible

| Domaine | Actuel (constaté) | Cible préprod CA7 |
|---|---|---|
| Environnement distinct | **Aucun** (F1). `render.yaml` décrit la pile de production. | Pile préprod dédiée, hors `render.yaml` ou dans un blueprint séparé (D-ENV-2) |
| API | `agrikonnect-api` → base de production | `<api-preprod>` → base préprod |
| Web | `agrikonnectweb`, `VITE_API_BASE_URL` = API de prod (valeur en clair dans `render.yaml`) | Site statique préprod, `VITE_API_BASE_URL` = API préprod |
| Supabase | 1 projet (production) | 2ᵉ projet dédié, `<ref-preprod>` distinct |
| PostgreSQL | Base de production, schéma « géré à part » | Base vierge ; 30 migrations rejouées ; seed de référence |
| Storage | Buckets de production | 3 buckets créés à part dans le projet préprod |
| Auth (e-mail) | SMTP Supabase de prod, contourne `EMAIL_PROVIDER` (F2) | SMTP Supabase **du projet préprod**, destinataires = boîtes autorisées (α) |
| E-mails applicatifs | `EMAIL_PROVIDER` (valeur prod non consultée) | `console` → journal Render préprod |
| SMS | `SMS_PROVIDER` (valeur non consultée) | Inchangé ; aucune route SMS appelée |
| Mobile | Profil EAS `preview` sans URL d'API dans `eas.json` ; URL prise dans l'environnement EAS `preview` (valeur non consultée) | Environnement EAS `preview` = API préprod **uniquement** (§7) |
| Sentry | Web : `environment=MODE` ; Mobile : `'production'`. Le même DSN mélangerait les événements. | DSN préprod distinct ou vide |
| Premier SUPER_ADMIN | `init-super-admin.mjs` (adresse codée en dur) | Procédure d'amorçage à décider (D-ENV-5) |
| Identification visuelle | **Aucun bandeau d'environnement** dans le code | Repères hors code (URL, nom de service, compte) ; bandeau = autorisation de code distincte (D-ENV-7) |

---

## 3. Services et ressources à prévoir (aucun n'est créé)

| # | Ressource | Fournisseur | Rôle | Remarques |
|---|---|---|---|---|
| R-1 | Service web Node « API préprod » | Render | Backend Express | `rootDir: backend`, `healthCheckPath: /api/v1/health`, `autoDeploy: false`, déploiement **sur commit figé** |
| R-2 | Site statique « Web préprod » | Render | SPA React/Vite | `rootDir: apps/web`, `npm ci && npm run build`, `dist`, réécriture `/* → /index.html`, CSP adaptée (§7) |
| R-3 | Projet Supabase « préprod » | Supabase | Auth + PostgreSQL + Storage | Projet **neuf**, jamais une branche ou une copie de la prod |
| R-4 | Buckets `media`, `private-documents`, `geospatial-imports` | Supabase Storage | Médias, pièces de vérification, imports géo | Aucune migration ne les crée ; leur visibilité doit reproduire celle de la prod (D-ENV-4) |
| R-5 | Environnement EAS `preview` (variables) | Expo/EAS | APK de recette | Le projet EAS `d5509c7c-…` est partagé avec la production : la séparation se fait **par environnement EAS** (§7, D-ENV-6) |
| R-6 | Projet Sentry préprod (optionnel) | Sentry | Erreurs préprod | Ou DSN vide : supervision désactivée |
| R-7 | Boîtes e-mail d'équipe | Fournisseur de l'équipe | ADM-1, ADM-2, PRD-E, PRD-T | Liste nominative fermée (D-CA7-5 α) |
| R-8 | Firebase (`GOOGLE_SERVICES_JSON`) | Google | Push Android | Non requis par CA7 : voir §4 et D-ENV-8 |

Hors périmètre (désactivés en préprod) : LiveKit/appels, temps réel, jobs, push serveur, SMS, S3, ACADEMIA et Marketplace (aucune donnée créée).

---

## 4. Matrice des variables par environnement

Légende :

- *Valeur* : valeur littérale proposée.
- **SECRET-PREPROD** : un secret **nouveau**, propre à la préprod et jamais copié de la prod. Il est saisi dans Render ou EAS par la personne habilitée.
- « non consulté » : la valeur de prod n'a pas été lue.

### 4.1 API (Render)

| Variable | Production (`render.yaml`) | Préprod CA7 (proposition) | Contrôle |
|---|---|---|---|
| `NODE_ENV` | `production` | `production` (mêmes garde-fous que la prod) | — |
| `SENTRY_ENVIRONMENT` | `production` | `preprod` | Tag visible dans Sentry |
| `SENTRY_DSN` | secret, non consulté | SECRET-PREPROD (projet distinct) **ou vide** | Jamais le DSN de prod |
| `DATABASE_URL`, `DIRECT_URL` | secret, non consulté | SECRET-PREPROD → projet `<ref-preprod>` | L'hôte doit contenir `<ref-preprod>` (§7, C-4) |
| `SUPABASE_URL` | secret, non consulté | `https://<ref-preprod>.supabase.co` | Même `<ref-preprod>` que la base |
| `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | secret, non consulté | SECRET-PREPROD (clés du projet préprod) | Vérifier le *ref* sans afficher la clé |
| `SUPABASE_BUCKET_MEDIA` / `SUPABASE_BUCKET_PRIVATE` / `GEOSPATIAL_STORAGE_BUCKET` | défauts | défauts (`media`, `private-documents`, `geospatial-imports`) dans le projet préprod | Buckets présents (§5) |
| `GEOSPATIAL_STORAGE_DRIVER` | défaut | défaut ou `supabase` (le système de fichiers Render n'est pas persistant) | D-ENV-4 |
| `MFA_ENCRYPTION_KEY`, `SETTINGS_SECRET_KEY` | secret, non consulté | SECRET-PREPROD **générés à neuf** | Démarrage refusé si absents ou trop courts |
| `CORS_ORIGIN` | `https://agrikonnectweb.onrender.com` | `https://<web-preprod>` **seul** | Pas de `*`, pas l'origine de prod |
| `PUBLIC_WEB_URL` | `https://agrikonnectweb.onrender.com` | `https://<web-preprod>` | Fixe le lien de confirmation e-mail |
| `EMAIL_PROVIDER` | secret, non consulté | `console` | Journal préprod |
| `EMAIL_API_KEY`, `EMAIL_WEBHOOK_URL` | non consultés | **non définis** | — |
| `EMAIL_FROM`, `EMAIL_VERIFIED_DOMAINS`, `CONTACT_NOTIFY_EMAIL` | non consultés | Non définis ou neutres (aucune adresse hors liste α) | — |
| `SMS_PROVIDER` et `SMS_*` / `TWILIO_*` | non consultés | **Ne pas modifier la valeur de prod ; pour la préprod, ne pas fournir d'identifiants réels** (D-ENV-3) | Routes SMS interdites pendant CA7 |
| `REALTIME_ENABLED`, `JOBS_ENABLED`, `CALLS_ENABLED`, `PUSH_ENABLED` | `false` | `false` | — |
| LiveKit, FCM, APNS | secrets, non consultés | **non définis** | — |
| `RATE_LIMIT_STORE` | défaut prod (`postgres`) | idem (base préprod) | — |
| `LOG_LEVEL` | défaut | défaut (`info`) ; pas de `debug` (§6.4) | — |

### 4.2 Web (Render, variables lues **au build**)

| Variable | Production | Préprod CA7 |
|---|---|---|
| `VITE_API_BASE_URL` | `https://agrikonnect-api.onrender.com/api/v1` | `https://<api-preprod>/api/v1` |
| `VITE_REALTIME_URL` | `https://agrikonnect-api.onrender.com` | `https://<api-preprod>` (inutilisé, car `VITE_REALTIME_ENABLED=false`) |
| `VITE_REALTIME_ENABLED` | `false` | `false` |
| `VITE_SENTRY_DSN` | secret, non consulté | DSN préprod ou **vide** (l'environnement Sentry vaudra `production` : §7, C-9) |
| `NODE_VERSION` | `22` | `22` |
| En-tête CSP | API de prod + `*.supabase.co` | API **préprod** + `*.supabase.co` (ou `<ref-preprod>.supabase.co`) |

### 4.3 Mobile (environnement EAS `preview`)

| Variable | Valeur préprod CA7 | Commentaire |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | `https://<api-preprod>/api/v1` | La garde actuelle exige seulement le https ; le **contrôle d'hôte** est en §7 |
| `EXPO_PUBLIC_REALTIME_ENABLED` | `false` | Déjà dans `eas.json` |
| `EXPO_PUBLIC_PUSH` | `true` dans `eas.json` | Le push serveur est désactivé (`PUSH_ENABLED=false`) ; impact à évaluer (D-ENV-8) |
| `EXPO_PUBLIC_NATIVE_CALLS` | `true` dans `eas.json` | `CALLS_ENABLED=false` côté API ; hors CA7 |
| `EXPO_PUBLIC_SENTRY_DSN` | DSN préprod ou **vide** | L'environnement Sentry vaudra `production` |
| `GOOGLE_SERVICES_JSON` | **Aucun fichier de prod.** Variable absente, ou fichier d'un projet Firebase de test | D-ENV-8 : une absence peut faire échouer le build Android si le plugin l'exige ; à vérifier avant le build |
| `SENTRY_DISABLE_AUTO_UPLOAD` | `true` (déjà dans `eas.json`) | Aucun envoi de sourcemaps |

---

## 5. Séparation Supabase : Auth, PostgreSQL, Storage

### 5.1 Projet

- Un **nouveau projet Supabase** (R-3), avec son propre *project ref*, sa propre base, son propre Auth et son propre Storage.
- **Interdit :** réutiliser le projet de prod, y ajouter un schéma `preprod`, ou utiliser une « branche » rattachée au projet de prod. Ces solutions partageraient Auth ou la facturation et casseraient l'isolement exigé par D-CA7-3.
- Le projet est créé ou désigné par la personne habilitée (autorisation A-2). Cette personne vérifie ensuite le *ref* : c'est le **seul identifiant** qui sera recopié dans la matrice §4, sans aucune clé.

### 5.2 PostgreSQL

- La base part **vierge**. On y applique les 30 migrations (§9) puis le seed de référence (`npm run seed`).
- **Aucune donnée de production n'est copiée** : ni dump, ni export de comptes, ni pièces jointes. Toute copie demanderait une décision séparée, hors de ce cadrage.
- La RLS vient des migrations Prisma (7 fichiers). Contrôle après migration, en lecture seule : liste des tables où `relrowsecurity = true`, comparée à la liste attendue tirée des migrations.

### 5.3 Auth

| Réglage | Valeur cible | Raison |
|---|---|---|
| Confirm email | **Activé** | Reproduire le parcours réel (403 `email_not_confirmed` avant confirmation) |
| Site URL / Redirect URLs | `https://<web-preprod>` **uniquement** | Un lien de confirmation ne doit jamais renvoyer vers le site de prod |
| SMTP | SMTP par défaut du projet préprod, ou SMTP d'équipe dédié (D-ENV-9) | F2 : ces e-mails contournent `EMAIL_PROVIDER` |
| Fournisseur Phone / SMS | Désactivé ou non configuré | Aucun SMS pendant CA7 |
| OAuth / fournisseurs tiers | Désactivés | Hors CA7 |

Le SMTP par défaut de Supabase est connu pour imposer des **limites d'envoi et de destinataires**. Elles sont à confirmer sur la documentation et le tableau de bord du projet (§11). Elles peuvent bloquer la création des 4 comptes si elles sont trop basses.

### 5.4 Storage

- Créer `media`, `private-documents` et `geospatial-imports` dans le projet préprod. Aucune migration ne le fait.
- La visibilité (public/privé) et les politiques doivent **reproduire la prod**. Elles sont relevées en lecture seule dans la console de prod par la personne habilitée (D-ENV-4).
- Aucun objet de prod n'est copié. Les pièces jointes D1–D6 sont des **fichiers de test neutres** (PDF ou image factices, sans donnée personnelle).

### 5.5 Vérifier sans exposer de secret

| Contrôle | Méthode sans révéler la valeur |
|---|---|
| L'URL Supabase de l'API est la préprod | Comparer le *ref* affiché dans Render à `<ref-preprod>` (le *ref* n'est pas un secret) |
| `DATABASE_URL` vise la préprod | La personne habilitée lit l'**hôte** seul dans Render (ou l'empreinte des 12 premiers caractères après `@`) ; jamais le mot de passe |
| Les clés anon et service_role appartiennent au projet préprod | Décoder la charge utile JWT **localement, sans la consigner** : le champ `ref` doit valoir `<ref-preprod>`. Ou bien : un appel `GET /api/v1/health` qui réussit, plus une inscription test qui apparaît dans **Auth préprod** et pas en prod |
| Aucune clé de prod n'est présente | Comparer les empreintes SHA-256 tronquées (8 caractères) des valeurs prod et préprod, calculées hors dépôt par la personne habilitée. Elles doivent différer |

---

## 6. Stratégie e-mail et SMS

### 6.1 Deux canaux e-mail distincts

| Canal | Déclencheur | Transport | En préprod CA7 |
|---|---|---|---|
| **E-A** — e-mails Supabase Auth | `/auth/register` → `auth.resend({type:'signup'})` (`auth.service.js:283-291`) | SMTP du **projet Supabase** (contourne `EMAIL_PROVIDER`, F2) | Réel, vers les **boîtes autorisées α** uniquement ; lien → `<web-preprod>` |
| **E-B** — e-mails applicatifs | Ex. décision de vérification (`verification.service.js:263`, vers `profile.email` du propriétaire) | `EMAIL_PROVIDER` | `console` : le contenu est écrit dans le **journal Render préprod** et rien ne part |

### 6.2 Boîtes autorisées (D-CA7-5 α)

- La liste est **fermée et nominative** : 4 adresses maximum (ADM-1, ADM-2, PRD-E, PRD-T). Ce sont des boîtes d'équipe contrôlées et explicitement autorisées.
- Elle est consignée hors dépôt. Ce document ne la recopie pas.
- Interdits : adresses jetables publiques, adresses de personnes extérieures, alias pointant vers des tiers.
- L'adresse codée en dur dans `init-super-admin.mjs` n'en fait **pas** partie d'office (D-ENV-5).

### 6.3 Vérifier la réception

| Vérification | Preuve attendue |
|---|---|
| E-A reçu | Capture de l'en-tête (expéditeur, objet, horodatage), avec le **lien masqué** |
| E-A pointe vers la préprod | Domaine du lien = `<web-preprod>` ou `<ref-preprod>.supabase.co`, jamais la prod |
| E-A consommé | Connexion PRD-T réussie après clic (plus de 403 `email_not_confirmed`) |
| E-B émis (S6 reformulé) | Ligne du journal Render préprod montrant l'envoi `console`, plus la **notification IN_APP** reçue par le propriétaire de l'organisation (D-CA7-4 i). `notified` ne prouve pas la livraison |

### 6.4 Protection des journaux

- Le mode `console` écrit le **contenu des e-mails** dans les journaux, liens d'action compris. L'accès aux journaux Render préprod est donc **limité aux membres CA7**.
- Les extraits sont **caviardés** (jetons, liens, adresses) avant d'être joints au rapport de recette.
- Pas de `LOG_LEVEL=debug`.
- Pas de *log drain* vers un service tiers sans décision.

### 6.5 SMS

- `SMS_PROVIDER` n'est **pas modifié** (décision d'entrée).
- `/auth/send-otp` et `/auth/verify-phone` sont **interdits** pendant CA7.
- `/auth/register` n'envoie pas de SMS (S0).
- Le parcours « compte téléphone seul » est **documenté comme non reproductible** (F3 : `/auth/register` exige l'e-mail).

### 6.6 Restauration

- Aucune variable de **production** n'est touchée par ce plan : il n'y a rien à restaurer côté prod.
- En fin de CA7, la préprod est mise en veille ou supprimée (A-10). La valeur `console` disparaît avec elle.

---

## 7. Contrôles anti-erreur contre la production

| # | Risque | Contrôle | Moment | Bloquant |
|---|---|---|---|---|
| C-1 | Build Web préprod pointant vers l'API de prod | Après le build Render préprod, chercher dans `dist/assets/*.js` l'hôte `agrikonnect-api.onrender.com` : **0 occurrence attendue**, et au moins 1 occurrence de `<api-preprod>`. Le site n'a pas de garde de build (repli `localhost`) | Après chaque build Web | Oui |
| C-2 | APK preview pointant vers la prod | 1) `eas env:list --environment preview` : contrôle de la valeur `EXPO_PUBLIC_API_BASE_URL` (non secrète). 2) Après le build, extraire le bundle de l'APK et chercher l'hôte de prod : 0 occurrence. La garde `verifierUrlApiDistribuee` ne vérifie que le https | Avant et après le build EAS | Oui |
| C-3 | APK de prod et APK préprod confondus sur un appareil | Même package `com.agrikonnect.africa` : **les deux ne coexistent pas**. Désinstaller toute version de prod de l'appareil de test et noter le numéro de build preview. L'URL d'API n'est pas affichée dans l'application | Avant la recette Mobile | Oui |
| C-4 | API préprod connectée à la base ou au Supabase de prod | Le *ref* dans `SUPABASE_URL` et l'hôte de `DATABASE_URL` valent `<ref-preprod>` (§5.5). Test croisé : un compte créé en préprod est **absent** de l'Auth de prod (consultation par la personne habilitée) | Avant la 1ʳᵉ inscription | Oui |
| C-5 | Requêtes du navigateur vers la prod | CSP préprod : `connect-src` limité à `<api-preprod>` et `*.supabase.co`. Toute requête vers l'API de prod est **bloquée par le navigateur** | Au déploiement Web | Oui |
| C-6 | CORS ouvert vers la prod | `CORS_ORIGIN` = `https://<web-preprod>` seul | Au déploiement API | Oui |
| C-7 | Lien de confirmation vers le site de prod | `PUBLIC_WEB_URL` et Site URL Auth = `<web-preprod>` ; contrôle du domaine dans le 1ᵉʳ e-mail E-A | 1ʳᵉ inscription | Oui |
| C-8 | Migration ou script lancé contre la prod | Voir §9 : environnement shell **vide** de toute variable prod, `backend/.env` **non utilisé** (renommé hors du chemin ou répertoire de travail dédié), *ref* contrôlé avant exécution, double contrôle à deux personnes | Avant toute écriture | Oui |
| C-9 | Événements Sentry préprod mêlés à la prod | DSN préprod distinct ou vide. `SENTRY_ENVIRONMENT=preprod` pour l'API. Le Web et le Mobile remonteraient `production` (code actuel) : **ne jamais réutiliser leur DSN de prod** | Configuration | Oui |
| C-10 | Confusion humaine d'onglets ou de journaux | Noms de services suffixés `-preprod` ; fenêtre de navigation **dédiée** (profil séparé) ; comptes CA7 distincts de tout compte de prod ; journal d'exécution horodaté. Pas de bandeau dans le code (D-ENV-7) | Toute la recette | Recommandé |
| C-11 | Déploiement automatique d'un commit non figé | `autoDeploy: false` ; déploiement manuel du **SHA consigné** | Chaque déploiement | Oui |
| C-12 | Mauvais environnement EAS utilisé | `eas build --profile preview` ⇒ `environment: preview` ; la variable préprod n'est définie **que** dans `preview`. Si l'environnement `preview` sert déjà à autre chose, voir D-ENV-6 | Avant le build | Oui |

**Double contrôle :** chaque contrôle marqué « Oui » est vérifié par **deux personnes** (l'exécutant et un vérificateur), puis consigné avant de passer à l'étape suivante. Cela reprend la règle du protocole CA7.

---

## 8. Procédure de déploiement (proposée, NON exécutée)

**Prérequis :** autorisations A-1 à A-4 (§14), et D-ENV-1/2 décidés.

1. **Figer le commit.** Consigner le SHA à déployer. Celui-ci doit être publié sur le dépôt distant : cela demande une autorisation de push distincte, car la référence locale `origin/main` (`5dcd636`) **ne prouve pas** l'état du serveur distant, et le service Render déploie depuis la branche distante.
2. **Créer l'API préprod (R-1)** dans Render, sans toucher `render.yaml`. Deux options : création manuelle, ou blueprint séparé (D-ENV-2). Paramètres : `rootDir: backend`, commandes de build et de démarrage **identiques à la prod** (relevées dans `render.yaml` au moment de l'autorisation), `healthCheckPath: /api/v1/health`, `autoDeploy: false`.
3. **Saisir les variables §4.1.** La personne habilitée saisit les secrets ; personne ne les recopie ailleurs.
4. **Ne pas démarrer avant les migrations** (§9). Une API démarrée sur une base vide échoue ou expose un schéma incomplet.
5. **Premier déploiement.** Attendre que `GET https://<api-preprod>/api/v1/health` réponde. Avec le plan `free`, une mise en veille entre deux usages peut imposer un démarrage à froid (§11).
6. **Créer le Web préprod (R-2)** avec les variables §4.2 et la CSP adaptée. Construire, puis appliquer **C-1**.
7. **Contrôles C-4 à C-7 et C-11.**
8. **Préparer l'environnement EAS `preview`** (§4.3), appliquer C-2/C-12, puis lancer le build (autorisation A-7). Installer sur l'appareil de test (C-3).

**Santé et redémarrage :**

- La vérification de santé Render utilise `/api/v1/health`.
- Un redémarrage se fait par « Restart » ou « Manual Deploy » du **même SHA**.
- Tout changement de variable Web impose un **rebuild**, car les variables sont lues au build.

**Journaux :** journaux Render du service préprod, avec un accès restreint (§6.4).

**Séparation des accès :**

- Membres de l'espace Render autorisés sur les services préprod uniquement, si le plan Render le permet (à confirmer, §11).
- Les membres Supabase du projet préprod sont distincts de ceux de la prod.

---

## 9. Procédure de migration (proposée, NON exécutée)

**Prérequis :** autorisation A-3, projet préprod vierge, *ref* consigné.

1. **Isoler l'environnement d'exécution.**
   - Utiliser un terminal neuf, sans variable héritée.
   - Ne pas exécuter depuis un répertoire où `backend/.env` serait lu : `prisma` et `dotenv/config` le chargent.
   - Rappel : `dotenv` ne remplace pas une variable **déjà définie**, mais remplit toutes celles qui **manquent**. Une variable omise serait donc prise dans le `.env` local (valeur non consultée, possiblement prod).
   - Le commentaire de `check-migrations.mjs` signale en plus que `prisma migrate deploy` relit `backend/.env` avec priorité sur la variable passée. Ce piège est documenté dans le dépôt.
2. **Contrôle préalable en lecture seule.** Se connecter à la base préprod et vérifier :
   - que `_prisma_migrations` est absente ou vide ;
   - que le *ref* de l'hôte vaut `<ref-preprod>` (double contrôle C-8).
3. **Rejouer à blanc localement.** `npm run check:migrations` sur une base jetable locale, déjà exécuté par la CI. Il confirme que la chaîne de 30 migrations s'applique et qu'il n'y a pas de dérive Prisma.
4. **Appliquer sur la préprod.** Deux options :
   - **(M-1)** `prisma migrate deploy`, avec `DATABASE_URL`/`DIRECT_URL` préprod **et** aucun `backend/.env` présent dans le chemin. Ce mode est recommandé : il renseigne `_prisma_migrations`.
   - **(M-2)** une variante du mécanisme `pg` de `check-migrations.mjs`. Elle demanderait un script nouveau, donc une autorisation de code.
5. **Seed de référence.** `npm run seed`, idempotent, sans aucun compte.
6. **Vérifier après coup, en lecture seule :**
   - 30 lignes dans `_prisma_migrations`, toutes appliquées ;
   - RLS active sur les tables attendues ;
   - tables de référence non vides ;
   - **0** ligne dans `profiles` et `organizations` avant l'amorçage.
7. **Buckets** (§5.4) : créés à part (A-4).

**Retour arrière :** pas de *down migration*. En cas d'échec, on **supprime et recrée le projet préprod** ; c'est sans risque puisqu'aucune donnée réelle n'y est stockée.

---

## 10. Comptes de test : création et nettoyage (protocole CA7 adapté, rien n'est créé)

### 10.1 Inventaire fermé (inchangé)

| Id | Rôle | Création en préprod | Particularité |
|---|---|---|---|
| **ADM-1** | SUPER_ADMIN | **Amorçage** (D-ENV-5) | MFA obligatoire pour accorder ou retirer des rôles (`requireSuperAdmin`) |
| **ADM-2** | ADMIN **temporaire** | `/auth/register` classique (boîte α), puis rôle ADMIN accordé par ADM-1 via `POST /admin/users/:id/roles` (`mfaCode`, `reason`) | Retrait obligatoire en fin de recette (`DELETE /admin/users/:id/roles/ADMIN`) |
| **PRD-E** | Producteur avec e-mail | `/auth/register` (boîte α) + confirmation E-A | Propriétaire `organization.createdBy` des demandes |
| **PRD-T** | Producteur « test » classique (D-CA7-4 i) | `/auth/register` avec e-mail de test α **et** téléphone de test | Le cas « téléphone seul » est **non reproductible** (F3) ; aucune route SMS appelée |
| **D1–D6** | Demandes de vérification | Créées **via l'API** par PRD-E / PRD-T, avec pièces neutres | Aucune donnée réelle |

S1–S8 restent ceux de `docs/CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md`. **S6 est reformulé** : la preuve est la notification IN_APP reçue par le propriétaire de l'organisation, plus la trace `console` de E-B dans le journal préprod (§6.3).

L'ordre de création, les numéros de téléphone de test et le choix des pièces jointes seront précisés à l'autorisation A-8. Ils ne sont pas fixés ici.

### 10.2 Amorçage ADM-1 en préprod

- Aucun seed ne crée de SUPER_ADMIN.
- Le seul mécanisme existant est `backend/scripts/init-super-admin.mjs`. Ses particularités :
  - adresse codée en dur ;
  - `email_confirm: true` : contourne E-A ;
  - mot de passe lu dans `SUPER_ADMIN_PASSWORD` ;
  - lit `env.js`, donc `dotenv` : piège C-8.
- Options : voir **D-ENV-5** (§13).

### 10.3 Double contrôle avant chaque décision

Avant chaque modération D1–D6, **deux personnes** confirment :

- l'identifiant de la demande ;
- le compte décideur (ADM-2) ;
- l'environnement (`<api-preprod>` dans la barre d'adresse ou le journal) ;
- le résultat attendu.

C'est la règle du cadrage CA7, sans changement.

### 10.4 Nettoyage (autorisation A-9)

| Élément | Méthode | Remarque |
|---|---|---|
| Rôle ADMIN d'ADM-2 | `DELETE /admin/users/:id/roles/ADMIN` (SUPER_ADMIN + MFA) | **Obligatoire**, même si la préprod est ensuite supprimée (traçabilité) |
| Comptes PRD-E, PRD-T, ADM-2 | `DELETE /admin/users/:id` (suppression logique, statut DELETED) | Les lignes Auth Supabase restent |
| D1–D6 | **Aucune route de suppression** de vérification | Elles restent dans la base préprod |
| Purge globale | `purger-comptes.mjs` **déconseillé** : il supprime **tous** les comptes sauf un | Hors périmètre ciblé |
| Fin de vie | **Suppression du projet Supabase préprod et des services Render préprod** (A-10) | Seul nettoyage complet ; recommandé après acceptation du rapport CA7 et archivage des preuves |

Les preuves (captures caviardées, extraits de journaux, `GET /admin/audit` filtré sur la fenêtre de recette) sont archivées **avant** toute suppression.

---

## 11. Coûts et limites à confirmer (aucun prix avancé)

| Poste | À confirmer auprès de | Pourquoi c'est important |
|---|---|---|
| Plan Render du service API préprod | Tarifs et conditions Render en vigueur | Le plan `free` peut mettre le service en **veille** après inactivité (démarrage à froid), limiter les heures mensuelles et les ressources. Risque d'expirations pendant S1–S8 |
| Plan Render du site statique | Idem | Quotas de bande passante et de minutes de build |
| Droits d'accès Render par service | Plan de l'espace Render | La séparation fine des accès (§8) peut dépendre du plan |
| Projet Supabase supplémentaire | Offre Supabase de l'organisation | Nombre de projets actifs autorisés, **mise en pause** des projets inactifs, quotas base, stockage et Auth |
| SMTP par défaut Supabase | Documentation et tableau de bord Supabase | Limites d'envoi et de destinataires. Peut imposer un SMTP dédié (D-ENV-9) |
| Builds EAS | Offre Expo du compte `omedevs-team` | Quota mensuel de builds, file d'attente |
| Sentry | Offre Sentry | Projet supplémentaire, ou désactivation |
| Firebase (si fichier de test) | Console Firebase | Projet de test supplémentaire (D-ENV-8) |

---

## 12. Risques résiduels et dépendances

| # | Risque / dépendance | Niveau | Atténuation |
|---|---|---|---|
| RE-1 | La préprod diffère de la prod par sa configuration (buckets, Auth, politiques) : un succès CA7 ne prouverait pas le comportement en prod | Moyen | Relever la configuration de prod en lecture seule (D-ENV-4) ; consigner chaque écart dans le rapport CA7 |
| RE-2 | Piège `backend/.env` / `dotenv` lors des migrations ou des scripts | **Élevé** | C-8, §9 étape 1, double contrôle |
| RE-3 | APK preview et APK de prod partagent le package et le projet EAS | Moyen | C-2, C-3, C-12, D-ENV-6 |
| RE-4 | Pas de garde de build Web sur l'hôte d'API | Moyen | C-1 + CSP C-5 |
| RE-5 | Pas d'indicateur visuel d'environnement | Moyen | C-10 ; D-ENV-7 (code, autorisation distincte) |
| RE-6 | Sentry Web et Mobile étiquettent `production` | Faible à moyen | DSN distinct ou vide (C-9) |
| RE-7 | Limites du SMTP Supabase ou e-mails en spam | Moyen | D-ENV-9 ; vérifier les dossiers spam des boîtes α |
| RE-8 | Démarrages à froid ou veille (plan `free`) | Faible à moyen | Réveil par `/health` avant chaque session ; à confirmer (§11) |
| RE-9 | Contenu des e-mails `console` présent dans les journaux | Moyen | §6.4 |
| RE-10 | Amorçage SUPER_ADMIN avec une adresse codée en dur | Moyen | D-ENV-5 |
| RE-11 | Doc `backend/docs/SUPABASE_CONNEXIONS.md` citée par `env.js` mais **absente** du dépôt | Faible | Le présent cadrage la supplée pour CA7 |
| RE-12 | État distant inconnu : `origin/main` local = `5dcd636`, HEAD local = `1dbbb3e`, en avance de 3 | **Bloquant pour le déploiement** | Le déploiement exige que les 3 commits soient publiés (autorisation de push A-1) |
| RE-13 | `GOOGLE_SERVICES_JSON` absent : impact sur le build Android | À confirmer | D-ENV-8 |
| Dépendances ouvertes | R1 (dépend de CA7), N3 (décision métier, **exclu**), N4 (réserve fonctionnelle V1), RK1–RK3, R2–R13 | — | Inchangées |

---

## 13. Décisions complémentaires requises

| Id | Question | Options | Recommandation |
|---|---|---|---|
| **D-ENV-1** | Noms des services et hôtes préprod | Suffixe `-preprod` / autre convention | `agrikonnect-api-preprod`, `agrikonnectweb-preprod` (distinction visuelle C-10) |
| **D-ENV-2** | Mode de création Render | (a) manuel dans le tableau de bord ; (b) blueprint **séparé** (nouveau fichier, autorisation de code) ; jamais via `render.yaml` | (a) pour CA7 : aucun fichier modifié |
| **D-ENV-3** | Valeur `SMS_PROVIDER` dans la préprod | (a) `console` ; (b) aucun identifiant fournisseur réel ; la prod reste inchangée dans tous les cas | (a), à confirmer compatible avec les garde-fous de démarrage |
| **D-ENV-4** | Configuration Storage et géospatiale | Reproduire la prod (relevé en lecture seule) / configuration minimale | Reproduire la prod |
| **D-ENV-5** | Amorçage ADM-1 | (a) `init-super-admin.mjs` tel quel (adresse codée en dur, hors liste α par défaut) ; (b) adaptation du script pour lire l'adresse dans l'environnement (**autorisation de code**) ; (c) création Auth manuelle plus insertion SQL manuelle (risque d'erreur) | (b), ou (a) si l'adresse codée en dur est explicitement ajoutée à la liste α |
| **D-ENV-6** | Environnement EAS | (a) `preview` existant dédié à la préprod ; (b) nouveau profil ou environnement EAS (`eas.json` modifié : autorisation de code) | (a) si `preview` n'est utilisé par rien d'autre (à vérifier par `eas env:list`) |
| **D-ENV-7** | Bandeau « PRÉPROD » | (a) aucun, repères hors code ; (b) bandeau conditionnel Web et Mobile (**autorisation de code**) | (a) pour CA7 ; (b) à envisager après V1 |
| **D-ENV-8** | Firebase / `GOOGLE_SERVICES_JSON` | (a) absent ; (b) projet Firebase de test | À trancher après vérification de l'effet sur le build |
| **D-ENV-9** | SMTP Auth préprod | (a) défaut Supabase ; (b) SMTP d'équipe dédié | (a) si les limites suffisent pour 4 comptes |
| **D-ENV-10** | Sentry préprod | (a) DSN vide ; (b) projet Sentry préprod | (a) : simple, aucun mélange |
| **D-ENV-11** | Sort de la préprod après CA7 | (a) suppression ; (b) conservation en veille pour une re-recette | (a) après archivage des preuves |

---

## 14. Autorisations distinctes pour les étapes futures

Aucune n'est accordée par ce document. Chacune doit être donnée explicitement, dans l'ordre.

| # | Autorisation | Contenu | Prérequis |
|---|---|---|---|
| **A-1** | Publication Git | Push des commits `a057385`, `3b82324`, `1dbbb3e` sur le dépôt distant (après vérification de l'état distant réel) | — |
| **A-2** | Projet Supabase préprod | Création ou désignation du projet ; relevé du *ref* | D-ENV-1 |
| **A-3** | Migrations et seed préprod | §9 étapes 1 à 6 | A-2 |
| **A-4** | Configuration Supabase préprod | Auth (Confirm email, URLs, SMTP), buckets et politiques Storage | A-2, D-ENV-4, D-ENV-9 |
| **A-5** | Services Render préprod | Création de l'API et du Web préprod, saisie des variables, 1ᵉʳ déploiement, contrôles C-1, C-4 à C-7, C-11 | A-1, A-3, A-4, D-ENV-1/2/3/10 |
| **A-6** | Amorçage ADM-1 | Selon D-ENV-5 (si (b) : autorisation de code préalable) | A-5 |
| **A-7** | Build EAS preview | Variables `preview`, build APK, contrôles C-2, C-3, C-12 | A-5, D-ENV-6/8 |
| **A-8** | Exécution CA7 | Création d'ADM-2, PRD-E, PRD-T et D1–D6 ; rôle ADMIN temporaire ; scénarios S1–S8 avec double contrôle | A-5, A-6 (A-7 pour C3/C4) |
| **A-9** | Nettoyage | Retrait ADMIN d'ADM-2, suppressions logiques, archivage des preuves | A-8 terminée |
| **A-10** | Fin de vie préprod | Suppression ou mise en veille des services et du projet | A-9, D-ENV-11 |
| *(code)* | Éventuelles évolutions | Bandeau (D-ENV-7), script d'amorçage (D-ENV-5 b), profil EAS (D-ENV-6 b), blueprint (D-ENV-2 b) | Hors CA7 si (a) retenu partout |

---

## Section 3 — Vérification des trois commits

| Commit | Parent | Fichiers | Hors `apps/web` / `apps/Mobile` |
|---|---|---|---|
| `a057385632b99e6e1e100f783e07bfd4f4d54c95` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | 8 : `apps/Mobile/src/app/admin/verifications.tsx`, `apps/Mobile/src/lib/decision-verification.ts`, `apps/Mobile/src/services/api/types.ts`, `apps/Mobile/tests/decision-verification.test.mts`, `apps/web/src/lib/decision-verification.ts`, `apps/web/src/pages/admin/Verifications.tsx`, `apps/web/src/services/types.ts`, `apps/web/tests/admin-verifications.test.tsx` | 0 |
| `3b823241e6f614c08324a90db282c5d8da4a4c5f` | `a057385…` | 2 : `apps/web/src/pages/admin/Dashboard.tsx`, `apps/web/tests/admin-dashboard-verifications.test.tsx` | 0 |
| `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `3b82324…` | 6 : `apps/web/src/pages/admin/Dashboard.tsx`, `apps/web/src/pages/farmer/Verification.tsx`, `apps/web/src/services/endpoints.ts`, `apps/web/src/services/types.ts`, `apps/web/tests/admin-dashboard-verifications.test.tsx`, `apps/web/tests/farmer-verification.test.tsx` | 0 |

Sortie brute (`git diff --name-only 5dcd636 HEAD -- backend supabase backend/prisma | wc -l`) : `0`.

- **Aucune modification du backend, des migrations ni de Supabase** dans ces trois commits.
- La chaîne est linéaire : `5dcd636 → a057385 → 3b82324 → 1dbbb3e`.
- `git merge-base --is-ancestor origin/main HEAD` → « origin/main ancêtre de HEAD ».
- **Réserve :** cette vérification porte sur la référence **locale** `origin/main`, qui ne prouve pas l'état actuel du dépôt distant. Aucune opération distante (`fetch`, `ls-remote`) n'a été faite.
- N3 (13 occurrences `Farm.verificationStatus === 'VERIFIED'`) : **non touché**.

---

## Tableau final

| Exigence | Statut |
|---|---|
| 1. Architecture cible et schéma | SATISFAIT (documentaire) |
| 2. Comparaison actuel / cible | SATISFAIT |
| 3. Services et ressources | SATISFAIT (proposés, non créés) |
| 4. Matrice des variables | SATISFAIT (noms et valeurs non secrètes ; secrets : AUTORISATION REQUISE pour la saisie) |
| 5. Séparation Supabase Auth / PostgreSQL / Storage | SATISFAIT (cadrage) ; mise en œuvre : AUTORISATION REQUISE (A-2, A-3, A-4) |
| 6. Stratégie e-mail / SMS | SATISFAIT ; limites SMTP : À CONFIRMER |
| 7. Contrôles anti-erreur | SATISFAIT (12 contrôles) ; bandeau visuel : NON SATISFAIT dans le code (D-ENV-7) |
| 8. Procédure de déploiement | SATISFAIT (non exécutée) ; AUTORISATION REQUISE (A-1, A-5) |
| 9. Procédure de migration | SATISFAIT (non exécutée) ; AUTORISATION REQUISE (A-3) |
| 10. Comptes de test et nettoyage | SATISFAIT (protocole adapté) ; amorçage ADM-1 : À CONFIRMER (D-ENV-5) |
| 11. Coûts et limites | À CONFIRMER (aucun prix avancé) |
| 12. Risques et dépendances | SATISFAIT |
| 13. Décisions complémentaires | À CONFIRMER (D-ENV-1 à D-ENV-11) |
| 14. Autorisations distinctes | SATISFAIT (A-1 à A-10) |
| Environnement isolé démontré | **NON SATISFAIT** |
| Publication des 3 commits sur le distant | **AUTORISATION REQUISE** (A-1) ; état distant non vérifié |
| CA7 exécutée et acceptée | **NON SATISFAIT** : Phase 2 V1 ouverte et non validée |

---

## État Git

| Élément | Avant le cadrage | Après le cadrage |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| HEAD | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| `origin/main` (référence locale) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Modifiés | 0 | 0 |
| Indexés | 0 | 0 |
| Non suivis | 7 : 6 documents `docs/` + `gerenere.md` | 8 : les mêmes + `docs/CADRAGE_ENVIRONNEMENT_PREPROD_ISOLE_CA7.md` |

`gerenere.md` n'a pas été modifié (empreinte de référence `ead0fb5c…`, contrôlée après rédaction).
