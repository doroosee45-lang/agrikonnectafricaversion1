# Audit backend V1 — AgriKonnect Africa

- **Date :** 2026-12-02
- **Code audité :** `main` @ `1d310f1`, dossier `backend/`
- **Production sondée :** `https://agrikonnect-api.onrender.com`

**Mode :** lecture seule.
- Aucune modification de code, aucune migration, aucune connexion à Supabase, aucun commit ni déploiement.
- Les seuls accès à la production sont des `GET` anonymes (`/health`, `/docs`, sondes de routes qui répondent 401 ou 404).
- Les exécutions de tests utilisent uniquement des bases PostgreSQL **embarquées et jetables**.

**Périmètre :** V1 uniquement.
- Les éléments V2 à V5 présents dans `main` sont signalés comme *débordement de périmètre*.
- Leur contenu n'a pas été audité.

---

## 0. Synthèse

| Niveau | Nb | Sujet |
|---|---|---|
| **Critique** | 2 | La production n'exécute pas le code V1 de `main` · prérequis de migration non vérifié avant tout déploiement |
| **Élevé** | 3 | Limiteur d'authentification partagé (10 req / 15 min / IP) · rôles et Super Admin modifiés hors transaction · 5 vulnérabilités `high` dans les dépendances de production |
| **Moyen** | 6 | Atomicité facultative (dépend de `Idempotency-Key`) · course sur la décision KYC · audit non atomique (coopératives, médias…) · IP d'audit falsifiable · garde-fous de traçabilité cassés · débordement de périmètre V2 à V5 dans `main` |
| **Faible** | 6 | Moindre privilège `SUPPORT_AGENT` · réutilisation de la clé de service · hygiène du dépôt · limiteur public inutilisé · écart à la charte sur l'auth inter-services · coût par requête authentifiée |

**Verdict :**
- Le code V1 de `main` est globalement solide sur la sécurité multi-tenant : authentification, isolation par organisation, propriété des ressources, RLS et contrôles d'intégrité sont vérifiés.
- Le risque principal est ailleurs : **ce code n'est pas celui qui tourne en production** (§2, C1).
- Son déploiement exige une vérification préalable de la base de production (§2, C2).

---

## 1. Constats vérifiés (conformes)

| # | Constat | Preuve |
|---|---|---|
| V-01 | Chaîne d'authentification robuste. Jeton Supabase validé côté serveur, profil applicatif obligatoire (403 sinon), seul le statut `ACTIVE` ouvre une session, aucun détail de statut divulgué. | `src/middleware/auth.js` (`refusAccesProfil`, `authentifier`) |
| V-02 | Isolation tenant. `X-Organization-Id` est seulement un *choix* parmi les appartenances. Une organisation étrangère renvoie **404**. Les rôles effectifs sont ceux de l'organisation active, plus les rôles de plateforme (pas de fuite de rôle inter-tenant). | `src/middleware/tenant.js` (`resolveTenant`, `rolesEffectifs`) |
| V-03 | Propriété des ressources vérifiée, avec 404 et cohérence parent/enfant : parcelle ↔ ferme, analyse de sol ↔ parcelle, membre ↔ coopérative, historique ↔ parcelle, documents KYC. | `farms/plots/productions/soil/cooperatives/media/verification *.service.js` (`assertOwnership`) |
| V-04 | Gouvernance renforcée. `requireSuperAdmin` exige le rôle **et** une preuve MFA liée au `session_id` (un jeton Supabase brut ne suffit pas). Nomination d'un Super Admin : MFA + mot de passe. Garde « dernier Super Admin ». | `src/middleware/authorize.js`, `admin.service.js` |
| V-05 | Messagerie et appels ouverts aux 8 rôles V1 (`messages.read/write`, `calls.join/start`). Écritures réservées aux comptes vérifiés, sauf `POST /messaging/sync`, qui est une lecture. | `src/shared/permissions.js:176-185`, `src/routes/index.js` (`gardeCommunication`) |
| V-06 | RLS activée sur **toutes** les tables `public` (boucle `pg_class`). Droits `anon`/`authenticated` révoqués, y compris les privilèges par défaut. `domain_events` couverte. | `migrations/20261031020000_revoke_anon_authenticated_grants`, `20261201000000_socle_v1_consolidation` |
| V-07 | Chaîne de migrations saine : **27 migrations appliquées sans erreur sur base vierge, aucun drift** avec `schema.prisma`. | `npm run check:migrations` → « ✅ Aucun drift » |
| V-08 | Tests V1 verts. Unitaires : **522 tests, 518 réussis, 0 échec, 4 ignorés** (gel V2/V3 documenté). Bout en bout (PostgreSQL embarqué) : **7/7**, dont le refus inter-tenant (404) et l'annulation complète sans outbox. | `npm run test:v1` du 2026-12-02 |
| V-09 | Isolation des tests garantie : la partie unitaire pointe vers une base volontairement injoignable (`127.0.0.1:1`). | `scripts/test-v1.mjs` (`BASE_ISOLEE`) |
| V-10 | Gestion d'erreurs. Pile d'appels exposée seulement en développement. Codes Prisma et SQLSTATE mappés (409/400/503 avec `retryAfterSeconds`). CORS refusé → 403. | `src/shared/http/errorHandler.js`, `src/app.js` |
| V-11 | Configuration fail-fast. Schéma Zod des variables, arrêt si messagerie incomplète ou `PUBLIC_WEB_URL` invalide en production. `MFA_ENCRYPTION_KEY` exigée en production. Alertes `pgbouncer=true` / `connection_limit`. | `src/config/env.js`, `databaseUrl.js`, `mfa.service.js` |
| V-12 | Webhook LiveKit. Corps brut plafonné à 64 ko, signature vérifiée, effet et journal dans une transaction. 404 si les appels sont désactivés. | `src/modules/calls/calls.webhook.js`, `src/app.js` |
| V-13 | Grandes requêtes. Limite de débit et authentification **avant** la lecture du corps sur les chemins volumineux ; corps JSON global limité à 1 Mo. | `src/app.js` |
| V-14 | Le test push vers un autre utilisateur est réservé aux administrateurs et audité. | `push.service.js` (`envoyerTest`) |
| V-15 | Carte publique : coordonnées arrondies (`PUBLIC_COORD_DECIMALS`), projections publiques dédiées. | `public.service.js` |
| V-16 | API d'intégration (Bloc 2/3) fermée par défaut. Jetons de 32 caractères minimum, comparés sur leur empreinte SHA-256 en temps constant, jamais acceptés ailleurs. | `src/middleware/serviceAuth.js` |
| V-17 | Contrat OpenAPI cohérent : **144 chemins, 100 % dans les montages V1**, version `1.0.0-V1`. | `src/docs/openapi.json` |
| V-18 | RBAC : `check:perms` → **0 permission utilisée sans définition**. | `npm run check:perms` |
| V-19 | Tâches planifiées V1 limitées à 3 : expiration des sonneries, purge des clés d'idempotence, purge des notifications. Arrêt propre (SIGTERM, filet de 10 s). | `src/jobs/index.js`, `src/server.js` |
| V-20 | Clé Firebase Admin présente dans `backend/` mais **ignorée par Git et absente de tout l'historique**. | `git check-ignore`, `git log --all` |

---

## 2. Risques critiques

### C1 — La production n'exécute pas le code V1 de `main`

**Preuves concordantes**

1. **Version.** `GET /api/v1/health` en production renvoie `"version":"1.0.0"`, alors que `main` renvoie `"1.0.0-V1"` (`src/routes/index.js`). Cette chaîne a été introduite par le commit `5dc44fa` du 2026-11-24.
2. **Date de démarrage.** `uptime` = 731 659 s, soit environ 8,5 jours au 2026-12-02 ~08:37. Le processus a donc démarré vers le 2026-11-23, **avant** `5dc44fa` et avant tous les lots de stabilisation (`444a171`, `0fbbc2a`, `5d6efc3`).
3. **Routes V2+ présentes en production** (401 = route montée, authentification requise) :
   - `/listings`, `/orders` : 401
   - `/geospatial/imports` : 401
   - `/public-api/v1/products` : 401
   - `/academia` : 401
   - Aucune de ces routes n'est montée dans `main`.
4. **Route V1 absente en production.** `/integration/events` renvoie **404** en production, alors que `main` la monte derrière `serviceAuth` et renverrait **401**.
5. **Déploiement manuel.** `render.yaml` indique `autoDeploy: false` : un push sur `main` ne redéploie rien.

**Conséquences**
- Les correctifs de sécurité et de stabilisation V1, ainsi que le socle (codes `PLT-`/`LOT-`, outbox `domain_events`, API d'intégration), **ne sont pas en production**.
- La production expose une surface V2 à V5 que le périmètre déclare gelée.
- Les résultats de `test:v1` décrivent `main`, **pas** la production.

### C2 — Prérequis de base non vérifié avant tout déploiement de `main`

- Le code de `main` écrit l'outbox **dans** la transaction des créations et modifications : `publishDomainEvent({ db: tx })` est strict en transaction.
- Le test de bout en bout n°7 le démontre : si `domain_events` est absente, `PATCH /plots/:id` renvoie **500** et la modification est entièrement annulée (journal `test:v1` : « The table `public.domain_events` does not exist »).
- Déployer `main` sur une base où la migration `20261201000000_socle_v1_consolidation` n'est pas appliquée **bloquerait donc les créations et modifications** de fermes, parcelles et récoltes.
- La chaîne contient aussi `20261125000000_academia_foundations`, qui relève de la V2 selon la charte. L'appliquer créerait des tables Academia en production V1.
- **Non vérifiable sans autorisation :** quelle base utilise la production (variable `DATABASE_URL` non synchronisée dans `render.yaml`) et quel est son état `_prisma_migrations`.

---

## 3. Anomalies

### Niveau élevé

**E1 — Limiteur d'authentification unique et très bas**

- `authLimiter` (une seule instance, mémoire locale) est partagé par `/auth/login`, `/auth/refresh`, `/auth/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/verify-phone`, `/send-otp`, `/mfa/verify` et `/mfa/disable`.
- En production, la limite est de **10 requêtes par 15 minutes par IP, tous points d'entrée confondus** (`src/middleware/rateLimit.js`, `auth.routes.js`).
- Le web et le mobile appellent `/auth/refresh` (`apps/web/src/services/endpoints.ts`, `apps/Mobile/src/services/api/endpoints.ts`).
- Derrière une IP partagée (NAT d'opérateur mobile, connexion d'une coopérative), quelques utilisateurs suffisent à bloquer connexions et renouvellements de session (429).
- Les compteurs repartent de zéro à chaque redémarrage et ne sont pas partagés entre instances.

**E2 — Attribution et révocation de rôles (y compris `SUPER_ADMIN`) hors transaction**

- `admin.service.js` (≈ l. 765-790 et 810-835) enchaîne `membership.update`, `audit()` et `publishDomainEvent()` sans `db: tx`. Hors transaction, l'audit et l'outbox **avalent leurs erreurs** (`shared/audit.js`, `shared/domainEvents.js`) : un changement de privilège peut donc rester **non audité**.
- Lecture-modification-écriture du tableau `roles` sans verrou : deux opérations simultanées peuvent perdre une mise à jour.
- `assertNotLastSuperAdmin` est évalué hors transaction : deux révocations simultanées peuvent supprimer le dernier Super Admin.

**E3 — Vulnérabilités des dépendances de production** (`npm audit --omit=dev`, 5 high)

| Paquet | Problème | Exposition |
|---|---|---|
| `body-parser` < 1.20.9 | Déni de service par octets après un corps compressé (GHSA-27r3-jxmh-p828) | Parseur appliqué à **toute** requête, avant authentification |
| `engine.io` ≤ 6.6.12, `ws` 8.0–8.22.2, `socket.io-adapter` | Déni de service (GHSA-v775-f652-7rv6, GHSA-37g9-w4hg-h9qr) | Réduite si `REALTIME_ENABLED=false` en production, à confirmer |
| `zod` < 4.6.6 | Épuisement mémoire sur des collections contraintes surdimensionnées (GHSA-mrhx-c7xc-m3w5) | Atténuée par la limite de corps de 1 Mo |

### Niveau moyen

**M1 — Atomicité facultative.**
- `executerIdempotent` n'ouvre une transaction **que si** l'en-tête `Idempotency-Key` est présent (`src/middleware/idempotency.js:226-229`). Sinon `executer(prisma)` s'exécute, et la donnée, l'audit et l'outbox deviennent trois écritures indépendantes, audit et outbox en « meilleur effort ».
- Concerne les créations de fermes, parcelles, récoltes et l'historique des parcelles.
- Les clients officiels envoient la clé (`endpoints.ts`, `idempotent: true`), mais le serveur ne l'impose pas : un script, un outil ou un futur client sans clé produit des écritures non atomiques.

**M2 — Décision KYC : course possible.**
- `verification.service.js` (`review`) vérifie `status === 'PENDING'` **avant** la transaction, puis fait un `update` inconditionnel.
- Deux validateurs simultanés peuvent statuer tous les deux, la dernière décision écrasant la première.
- L'audit est écrit hors transaction.

**M3 — Audit non atomique dans plusieurs modules V1.**

| Module | Écritures | `audit()` | Transactions |
|---|---|---|---|
| `cooperatives` | 8 | 7 | **0** |
| `media` | 3 | 2 | **0** |
| `verification` | 3 | 2 | **0** |
| `reports` | 2 | 2 | **0** |

L'audit est écrit hors transaction et ses échecs sont avalés.

**M4 — IP d'audit falsifiable.**
- `shared/audit.js` prend en priorité le **premier** élément de `X-Forwarded-For`, valeur fournie par le client.
- `trust proxy 1` rend pourtant `req.ip` fiable derrière Render.
- Un client peut donc inscrire n'importe quelle IP dans le journal d'audit.

**M5 — Garde-fous de traçabilité inopérants.**
- `scripts/check-traceability.mjs:138` cherche les imports entre guillemets simples. `src/routes/index.js` utilise des guillemets doubles depuis `0fbbc2a` : l'outil déclare à tort `/auth`, `/farms`, `/plots`, `/productions`, `/messaging`… « non montés » (53 ✗).
- `check:req` évalue le cahier des charges V1 à V5 et ressort donc rouge par construction (familles MKT, ORD, AI, IOT, PRJ…).
- Ces deux contrôles ne protègent plus la V1.

**M6 — Débordement de périmètre V2 à V5 dans `main`.**
- `schema.prisma` compte 111 modèles, dont Listing, Order, Invoice, Project, InvestorProfile, ApiKey, IotDevice et Academia\*.
- Migration `academia_foundations` présente.
- 106 des 152 permissions sont définies sans être utilisées (`check:perms`).
- `media.service.js` référence `listing`.
- `GET /` et `GET /docs` annoncent `version: 5.0.0`, `scope: V1 FARM · V2 MARKET · … V5 GLOBAL` et des routes `/public-api/v1/*` non montées (`src/app.js`).
- `app.js` route encore des parseurs vers `/geospatial/imports`, qui n'est pas monté.

### Niveau faible

- **F1 — Moindre privilège.** `SUPPORT_AGENT` fait partie de `PRODUCER` et reçoit `farms.write`, `plots.write` et `productions.write` dans son organisation (`permissions.js:8-14, 54-62`).
- **F2 — Réutilisation de clé.** `SETTINGS_SECRET_KEY` se rabat sur `SUPABASE_SERVICE_ROLE_KEY` (`admin.settings.service.js:58`). Faire tourner la clé de service rendrait les paramètres chiffrés illisibles.
- **F3 — Hygiène du dépôt.** 13 scripts et fichiers SQL ponctuels sont versionnés à la racine de `backend/` (`fix-*.mjs`, `debug-delta.mjs`, `test-*-sandbox.mjs`, `*.sql`, `har.md`, `mess.md`). `bootstrap-super-admin.sql` contient une **adresse e-mail personnelle en clair**. Les SQL manuels sont déjà couverts par la migration `admin_governance` : il n'y a pas de dérive de schéma.
- **F4 — Limiteur public inutilisé.** `publicRateLimit` est défini mais jamais utilisé : les routes publiques (`/public/map`, `/public/farms`, QR) ne sont protégées que par le limiteur global.
- **F5 — Écart à la charte.** L'auth inter-services repose sur un jeton porteur statique, alors que la charte prévoit JWT/HMAC + Idempotency-Key. C'est acceptable pour des `GET` en lecture seule, mais ce n'est pas le contrat cible.
- **F6 — Coût par requête authentifiée.** Chaque requête authentifiée fait un appel réseau `supabase.auth.getUser`, puis une requête profil + appartenances, sans cache. Limiteurs en mémoire et tâches en `setInterval` dans le processus : la mise à l'échelle sur plusieurs instances est impossible en l'état.

---

## 4. Réserves (non vérifiables sans autorisation)

1. **Base de production.** Identité de la base utilisée par l'API Render, état de `_prisma_migrations`, état réel de la RLS et des droits. Il faudrait une lecture `prisma migrate status` ou des requêtes SQL en lecture sur la base de production.
2. **Variables Render.** `DATABASE_URL` (`pgbouncer=true`, `connection_limit`), `MFA_ENCRYPTION_KEY`, `SETTINGS_SECRET_KEY`, `INTEGRATION_SERVICE_TOKENS`, `CALLS_ENABLED`, `REALTIME_ENABLED`, offre Render réelle.
3. **Code effectivement déployé.** Le commit précis tournant en production n'est pas identifiable depuis l'extérieur (`/health` ne publie pas de commit).
4. **Hors champ de cet audit.** Tests de charge, test d'intrusion manuel, revue des clients web et mobile.

---

## 5. Recommandations priorisées

**P0 — Avant toute autre action**

1. **Inventorier la production, en lecture seule et sur autorisation.** Base utilisée, `prisma migrate status`, présence de `domain_events`, `plots.code` et `productions.lot_code`, variables Render.
2. **Préparer le déploiement de `main`.**
   - Décider du sort de `academia_foundations` (V2).
   - Appliquer les migrations V1 manquantes **avant** de déployer le code.
   - Prévoir un retour arrière.
3. **Corriger E1 avant le déploiement.**
   - Limiteur dédié et plus large pour `/auth/refresh`.
   - Limiteurs distincts pour connexion, OTP et MFA.
   - Clé de comptage IP + identifiant quand c'est possible.
4. **Après déploiement, vérifier :**
   - `/health` → `1.0.0-V1` ;
   - `/listings` → 404 ;
   - `/integration/events` → 401 ;
   - création ferme → parcelle → récolte avec ligne d'outbox.

**P1 — Stabilisation**

5. `npm audit fix` (sans changement cassant) pour `body-parser`, `ws`, `engine.io` et `socket.io-adapter`. Évaluer séparément la montée de `zod`, qui est un changement majeur.
6. **E2.** Attribution et révocation de rôles dans `prisma.$transaction` (mise à jour + audit + outbox avec `db: tx`), garde « dernier Super Admin » dans la transaction.
7. **M2.** Décision KYC par `updateMany({ where: { id, status: 'PENDING' } })` avec contrôle du nombre de lignes, audit dans la transaction.
8. **M1.** Exécuter les créations V1 **toujours** en transaction (avec ou sans `Idempotency-Key`). La clé ne sert alors plus qu'au rejeu.

**P2 — Robustesse et cohérence**

9. **M3.** Envelopper les écritures des coopératives, médias, vérifications et signalements avec leur audit dans des transactions.
10. **M4.** Utiliser `req.ip` pour l'audit.
11. **M5.** Corriger l'analyse des imports de `check-traceability.mjs` et restreindre `check:req` aux exigences V1.
12. **M6.** Aligner les métadonnées `/` et `/docs` sur `1.0.0-V1`, retirer les parseurs vers des routes non montées, et documenter la stratégie pour les modèles V2+ conservés dans le schéma.
13. **F1, F2, F3.** Retirer `SUPPORT_AGENT` des droits d'écriture producteur, rendre `SETTINGS_SECRET_KEY` obligatoire en production, sortir les scripts ponctuels du dépôt (et l'adresse e-mail de `bootstrap-super-admin.sql`).

**P3 — Montée en charge**

14. **F6.** Vérification locale des JWT Supabase (JWKS) ou cache court. Redis pour la limitation de débit et une file de tâches dès qu'il y a plus d'une instance, conformément à la charte.
15. Exposer le commit déployé dans `/health` pour rendre C1 détectable immédiatement à l'avenir.

---

## Annexe — Commandes exécutées

| Commande | Résultat |
|---|---|
| `npm run test:v1` | Unitaires 522 / 518 réussis / 0 échec / 4 ignorés · bout en bout 7/7 · sortie 0 |
| `npm run check:migrations` (PostgreSQL embarqué) | 27 migrations OK · aucun drift |
| `npm run check:perms` | 46 utilisées / 152 définies · 0 manquante · 106 non utilisées |
| `npm run check:trace` | 53 ✗ (faux négatifs, voir M5) |
| `npm run check:req` | Rouge par construction, périmètre V1 à V5 (voir M5) |
| `npm run check` · `node --check` | OK |
| `npm audit --omit=dev` | 5 vulnérabilités high |
| Sondes `GET` anonymes en production | `/health` 200 (`1.0.0`, uptime 731 659 s) · `/listings`, `/orders`, `/geospatial/imports`, `/public-api/v1/products`, `/academia` : 401 · `/integration/events` : 404 · `/transports` : 404 |
