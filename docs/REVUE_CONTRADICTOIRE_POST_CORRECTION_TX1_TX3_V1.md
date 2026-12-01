# Revue contradictoire post-correction TX-1 et TX-3 : Backend V1 (27/11/2026)

**Destinataire :** responsable du projet et architecte logiciel.
**Périmètre :** Backend V1 uniquement.

**Ce qui n'a pas été fait :**
- aucune migration ;
- aucune opération sur Supabase réel ;
- aucun compte réel modifié ;
- aucun script de purge ;
- aucun déploiement ;
- aucune opération Git qui modifie l'état.

**Statuts :** CONÇU, IMPLÉMENTÉ (local, non committé), TESTÉ (banc), VALIDÉ (réel). **Rien n'est VALIDÉ.**

**Environnement de toutes les mesures :**
- PostgreSQL 18.4 **embarqué** et isolé ;
- **faux GoTrue** ;
- serveur Express réel (instance A) ;
- pour DB-RC2, une **seconde instance Backend dans un processus Node séparé** (instance B, son propre pool Prisma) sur la même base ;
- **pas de PgBouncer** ;
- base réelle et Supabase réel rendus injoignables.

---

## 1. État exact du dépôt au début de la mission

| Élément | Valeur |
|---|---|
| Branche | `feature/push-fcm` (non modifiée) |
| `HEAD` | `0676118` (non modifié) |
| Entrées non committées | **106** (99 recensées + 7 de la mission TX-1/TX-3) |
| Remisages (stash) | 0 |
| 7 fichiers de l'autre contributeur | Empreintes SHA-256 identiques (`0e26aad8d0cf`, `37561313d34b`, `d6498d99ad29`, `c587ad02e3a8`, `2a181a93de82`, `60a777a7252a`, `b7c55adf9886`) |

**Commandes, en lecture seule :**
- `git branch --show-current`, `git rev-parse --short HEAD` ;
- `git status --porcelain`, `git stash list` ;
- `sha256sum` sur les 7 fichiers ;
- `git diff --numstat` ;
- `git log`, `git show` (historique des règles d'inscription).

## 2. Commit et branche observés

`feature/push-fcm` @ `0676118`. Aucune opération Git n'a modifié l'état.

## 3. Fichiers inspectés

| Zone | Fichiers |
|---|---|
| Authentification | `src/modules/auth/auth.service.js` (`login`, `refresh`, `logout`, `recupererCompteOrphelin`, `roleOrigineFiable`, `syncProfile`), `auth.schema.js`, `auth.routes.js`, `src/middleware/auth.js`, `src/middleware/authorize.js` (`requireSuperAdmin`, `requireMfa`), `src/middleware/tenant.js` |
| Temps réel | `src/realtime/index.js` (`chargerProfilActif`, poignée de main) |
| Administration | `src/modules/admin/admin.service.js` (`updateUserStatus`, `grantRole`, `resolveTargetMembership`, et tous les écrivains de `profiles.status`), `admin.schema.js`, `admin.routes.js`, `src/modules/users/users.service.js` (`deleteMe`) |
| Messagerie | `src/modules/messaging/messaging.service.js` (`createGroup`, `validateAllowedOrgs`, `addGroupMember`, `removeGroupMember`) ; clients Web `pages/app/Messages.tsx`, Mobile `app/messages/index.tsx` et `new.tsx` |
| Erreurs et verrous | `src/shared/http/errorHandler.js`, `src/shared/verrous.js`, `src/shared/audit.js` |
| Outils et banc | `scripts/reconcilier-comptes.mjs`, `tests/e2e/support/fake-gotrue.mjs`, `harness.mjs`, `socketClient.mjs` |
| Tests modifiés | `reconciliationComptesV1`, `arbitragesStabilisationV1`, `tx1tx3CorrectionsV1`, `fake-gotrue` |

## 4. Défauts réellement reproduits

**Mesure :** `tests/e2e/revuePostCorrectionTx1Tx3V1.e2e.test.mjs` (nouveau), exécuté sur le code **avant** les corrections de cette revue → **10 tests, 8 réussis, 2 en échec**. S'y ajoute une sonde hors base sur `errorHandler`.

| Code | Défaut reproduit | Mesure avant | Origine | Gravité |
|---|---|---|---|---|
| **TX1-RC3a** | Le profil trouvé par e-mail appartient à un **autre** utilisateur Supabase (l'utilisateur Supabase du profil A a disparu, puis l'adresse a été réutilisée par B). La connexion de B se poursuivait avec le profil A et l'identifiant de B. | **404 « Ressource introuvable »**, aucune trace (le profil A n'est pas modifié) | Préexistant, hors du chemin de récupération | Moyenne : message trompeur, conflit invisible pour le support |
| **TX1-RC4** | Échec SQL de l'écriture d'audit pendant la récupération : PostgreSQL annule la transaction, `audit()` **avale** l'erreur, et Prisma valide la transaction **sans signaler d'erreur**. La récupération est annoncée réussie alors que **rien n'est enregistré**. | Connexion **404** (l'étape suivante ne trouve pas le profil) | Correction TX-1 (audit appelé dans la transaction) | Moyenne : l'atomicité affichée était fausse en cas d'échec d'audit |
| **DB-RC1** | Le filet par expression régulière (`/lock timeout/`) sur le message classait en **503 `DB_LOCK_TIMEOUT`** une erreur SQL quelconque dont le texte contient « lock timeout » | P2010 / 23505 au message piégé → **503, Retry-After 1** ; idem sans `meta.code` | Correction TX-1/TX-3 précédente | Faible : erreur métier rejouée à tort |
| **DEF-LOGOUT** (révélé par la correction de BANC-1) | `POST /auth/logout` appelait `admin.signOut(jeton)` **sans portée**, donc `global` par défaut (`auth-js` 2.109.0, `GoTrueAdminApi.js:67`). Se déconnecter d'un appareil révoquait **toutes** les sessions de l'utilisateur, à l'inverse de l'intention testée par RV-1 (« l'appareil 2 reste connecté »). | Une fois le faux GoTrue rendu fidèle : `revocationSocketsV1` **RV-5 en échec** (le jeton de l'appareil 2 est révoqué → Socket.IO `UNAUTHORIZED`) | **Préexistant**, masqué par le banc | **Moyenne** : déconnexion involontaire de tous les appareils (mobile et web) |
| **BANC-1** | Le faux GoTrue ignorait la portée `global` de `signOut` et ne fermait que le jeton présenté. La révocation « globale » n'était donc **pas réellement exercée** par le test TX1-C5, qui vérifiait seulement l'appel. | TX1-RC1a : ancien jeton accepté par le faux Supabase, ancien jeton de rafraîchissement **200** | Banc de test | Preuve insuffisante (pas un défaut du produit) |

**Constats sans défaut nouveau (réussis dès le premier passage) :**
- TX1-RC1b : défense en profondeur ;
- TX3-RC1 et TX3-RC2 : constats ;
- DB-RC1 : forme réelle de l'erreur Prisma ;
- DB-RC2a, b et c : deux instances.

## 5. Revue de la révocation de session (TX1-RC1)

| Question | Réponse | Niveau |
|---|---|---|
| Que révoque `signOut(jwt, 'global')` ? | Côté GoTrue : **toutes les sessions** de l'utilisateur et **tous ses jetons de rafraîchissement**. C'est la portée par défaut de `supabase-js`. | ANALYSÉ (documentation GoTrue et supabase-js) ; sur le banc : SIMULÉ après correction du faux GoTrue (BANC-1) |
| Le jeton d'accès existant reste-t-il utilisable ? | Un JWT reste **cryptographiquement valide jusqu'à son expiration** (1 h par défaut). Le Backend ne le vérifie pas lui-même : il appelle `supabase.auth.getUser(token)`, donc GoTrue `/user`, qui refuse un jeton dont la session a été supprimée. | ANALYSÉ pour le vrai GoTrue ; TESTÉ sur le banc (TX1-RC1a : API **401**) |
| Le jeton de rafraîchissement ? | Révoqué : `/auth/refresh` répond **401** | TESTÉ (banc, faux GoTrue corrigé) |
| Le Backend accepte-t-il encore le jeton ? | **Non**, et **indépendamment de la révocation** : le middleware refuse tout profil `RECOVERY_PENDING` (403) ou absent (403 `profileSyncRequired`). Même une session Supabase **neuve**, ouverte après le refus, est refusée. | TESTÉ (TX1-RC1b) |
| Routes protégées, MFA, push, notifications, messagerie, Socket.IO | `GET /me`, `POST /auth/mfa/setup`, `POST /me/push-devices`, `GET /notifications`, `GET /messaging/conversations` → **403 `recoveryPending`** ; Socket.IO → **refusé** (`44 UNAUTHORIZED`, `chargerProfilActif` exige `ACTIVE`) | TESTÉ |
| Déconnexion ordinaire (`/auth/logout`) | **Défaut DEF-LOGOUT corrigé** : elle révoquait toutes les sessions (portée `global` par défaut) ; désormais `local` | TESTÉ (banc fidèle à la portée) ; ANALYSÉ pour Supabase réel |
| Autres sessions légitimes touchées ? | La révocation `global` ne vise que l'utilisateur Supabase **refusé**. Ce compte n'a, par construction, aucune session légitime dans l'application : profil absent, en récupération, ou en conflit. | ANALYSÉ |
| **Risque résiduel 1** | `/auth/refresh` **renouvelle les jetons sans regarder le profil** (TX1-RC1b : 200). Ces jetons sont refusés par l'API (403), mais rien ne les refuse à la source. | TESTÉ (constat), non corrigé |
| **Risque résiduel 2** | Un JWT révoqué reste accepté, jusqu'à son expiration, par les services Supabase qui vérifient seulement la signature (PostgREST, Storage), si des droits `authenticated` et des politiques RLS l'y autorisent | ANALYSÉ, **non vérifié** : il faut lire les droits et les RLS sur Supabase (L4 élargie, non autorisée) |

**Conclusion :** la frontière de sécurité **réelle** est le middleware et la poignée de main Socket.IO (TESTÉ), pas `signOut`. La révocation est une défense supplémentaire. Son effet réel sur Supabase reste **à vérifier en préproduction**.

## 6. Cycle de vie des comptes `RECOVERY_PENDING` (TX1-RC2)

| Étape | Comportement actuel | Niveau |
|---|---|---|
| Entrée | Connexion ou `sync-profile` d'un utilisateur Supabase **sans profil**, à l'identité **valide**, mais **sans type de compte fiable** (ni `app_metadata`, ni audit de compensation) | TESTÉ |
| Cas voisins sans profil créé | Identité invalide → aucun profil, 403, trace `recovery_rejected`. Conflit d'e-mail ou de téléphone → aucun profil, 409, trace `recovery_conflict`. | TESTÉ |
| Routes accessibles | **Aucune route applicative.** Seules `/auth/login` (403 après le mot de passe) et `/auth/refresh` (jetons inutilisables) répondent. `/auth/logout` et `/auth/sync-profile` passent le middleware, qui les refuse ensuite en 403. | TESTÉ |
| Sortie | **Aucune aujourd'hui.** L'administrateur ne peut ni activer, ni suspendre, ni attribuer un rôle (409). La suppression du compte (`DELETED`) reste possible. | TESTÉ |
| Blocage définitif ? | **Oui, en l'état**, jusqu'à une procédure de résolution | Constat |
| Cas qui exigent le support | Tous les comptes `RECOVERY_PENDING`, `recovery_rejected` et `recovery_conflict` | — |
| Le support peut-il résoudre sans contourner le RBAC ? | **Non** : aucun chemin autorisé n'existe, et c'est voulu tant que la procédure n'est pas arbitrée | — |

## 7. Proposition de procédure de résolution sécurisée

**Statut : CONÇU.** À arbitrer, **non implémenté**, et sans aucun raccourci d'activation.

1. **Acteur autorisé.** `SUPER_ADMIN` seul, avec une **preuve MFA fraîche** (`requireSuperAdmin`, déjà en place). Une **double validation** est recommandée : un second administrateur approuve, et l'auteur d'une demande ne peut pas l'approuver lui-même.
2. **Demande.** Ouverte par le support à partir du rapport de réconciliation, en lecture seule. Elle comporte le motif, l'identifiant Supabase et la référence du contact avec l'utilisateur.
3. **Vérification d'identité, hors application.**
   - Contrôle par le canal vérifié de l'adresse ou du téléphone portés par Supabase : lien ou code envoyé à ce canal, et non saisi par l'agent.
   - Rapprochement avec l'inscription d'origine : date de création Supabase, audits disponibles.
   - Aucune donnée n'est copiée depuis `user_metadata` sans contrôle.
4. **Vérification du type de compte.**
   - Seuls les 7 types en libre-service sont possibles.
   - Les types attribués par un administrateur (AGRONOMIST, SUPPORT_AGENT) et les rôles de gouvernance **suivent leur propre procédure**, jamais celle-ci.
   - Justificatif requis selon le type, comme pour la vérification des organisations en V1 (COOPERATIVE_ADMIN, AGRICULTURAL_COMPANY).
5. **Vérification de l'organisation.**
   - Création d'une organisation **nouvelle**, par la règle unique `creerEspaceDuCompte`.
   - **Jamais de rattachement** à une organisation existante dans cette procédure : le rattachement passe par l'invitation habituelle.
6. **Contrôle des conflits.**
   - E-mail et téléphone libres.
   - Aucun profil `DELETED` réutilisé.
   - En cas de conflit, la procédure s'arrête : la fusion est hors périmètre et demande une décision dédiée.
7. **Application.**
   - Une transaction unique, avec un verrou par compte et une attente bornée.
   - La transaction crée l'organisation et l'adhésion, passe le statut de `RECOVERY_PENDING` à `ACTIVE`, et écrit un audit **strict** (`auth.profile.recovery_resolved` : acteur, approbateur, type, preuves référencées, avant et après).
8. **Refus.**
   - Le statut reste `RECOVERY_PENDING`, ou le compte passe en suppression logique sur décision.
   - Audit `auth.profile.recovery_refused` avec le motif.
   - L'utilisateur est informé par le canal vérifié.
9. **Reprise.**
   - Idempotence : une résolution déjà appliquée ne refait rien.
   - Une demande refusée peut être rouverte avec de nouvelles preuves.
   - Toute panne annule l'ensemble.
10. **Contrôles à tester avant mise en service :**
    - RBAC (seul un `SUPER_ADMIN` avec MFA) ;
    - double validation ;
    - concurrence (deux résolutions simultanées) ;
    - conflit ;
    - audit strict ;
    - refus ;
    - reprise.

## 8. Revue TX-3 (TX3-RC1 à RC3)

### 8.1 Identité logique (TX3-RC1) : TESTÉ, conforme à la règle documentée

| Cas | Résultat |
|---|---|
| « famille kivu » contre « Famille Kivu » | **autre** groupe (sensible à la casse) |
| « Famille  Kivu » (deux espaces) | **autre** groupe (espaces internes significatifs) |
| « ␣␣Famille Kivu␣␣ » | **même** groupe (espaces de bord ignorés) |
| Même nom et mêmes membres, autre description | **même** groupe (description exclue) |
| Doublons stockés `[A, E, E]` | **même** groupe (TX3-6) |
| Membre en plus ou en moins, groupe archivé | **autre** groupe (TX3-C2) |

**Constat :** une réutilisation est annoncée comme une création (**201**), et la nouvelle description est **ignorée sans avertissement**.

**Divergence ailleurs ?** Recherche : `createGroup` est le **seul** endroit qui calcule l'identité d'un groupe. `addGroupMember` et `removeGroupMember` modifient les membres d'un groupe existant sans recalculer son identité, et sans le verrou de création (préexistant, ANALYSÉ).

### 8.2 Membres non autorisés retirés en silence (TX3-RC2) : TESTÉ, règle non modifiée

**Règle actuelle** (`validateAllowedOrgs`) : une organisation est gardée si elle **existe**, n'est **pas supprimée**, et, pour un non-administrateur de la plateforme, est du **même pays** que l'organisation active.

| Organisation demandée | Effet |
|---|---|
| Inconnue | retirée en silence |
| Supprimée (`deletedAt`) | retirée en silence |
| D'un autre pays | retirée en silence |
| Toutes invalides | **403** « Aucun membre autorisé sélectionné » |

**Mesure :**
- 4 organisations demandées (1 valide, 1 inconnue, 1 supprimée, 1 d'un autre pays) → **201**, 2 participants enregistrés (l'administrateur et l'organisation valide) ;
- la réponse ne dit **rien** des organisations retirées.

**Organisations « non accessibles » :** il n'existe **aucune** notion de relation ou de consentement. **Toute** organisation du même pays peut être ajoutée à un groupe. C'est préexistant, à arbitrer avec la vie privée et l'annuaire.

**Web et Mobile :**
- les deux affichent « Créer le groupe (N) », où N est le nombre **sélectionné** ;
- ils n'exploitent de la réponse que son identifiant ;
- aucun des deux ne signale un retrait ni une réutilisation ;
- leurs sélecteurs viennent de l'annuaire des contacts : un retrait n'arrive donc que sur une donnée périmée (organisation supprimée ou pays modifié depuis l'affichage) ;
- comportement identique sur les deux plateformes (ANALYSÉ).

**Arbitrage proposé (décision réservée) :**

| Option | Pour | Contre |
|---|---|---|
| **A. Rejeter toute la création si un participant est invalide (422, liste des identifiants refusés sans distinguer la cause)** | Intention du créateur respectée : jamais de groupe différent de celui demandé, et aucune réutilisation sur un ensemble tronqué. Ne révèle pas si une organisation existe ou à quel pays elle appartient. Cohérent avec le refus actuel quand tous sont invalides. | Le créateur doit recommencer, mais le cas est rare (donnée périmée) |
| B. Garder les autorisés et renvoyer les rejetés | Moins d'échecs | Le groupe créé diffère de l'intention ; risque de **réutiliser** un groupe existant sur l'ensemble tronqué ; la cause du rejet peut révéler des informations |
| C. Rejeter, et renvoyer la cause par identifiant | Diagnostic précis | Énumération (existence, pays) |

**Recommandation : A.** C'est la plus sûre pour le modèle de sécurité : aucune fuite d'information, et pas de groupe différent de celui voulu. Elle demande une adaptation minime des messages Web et Mobile. **Non implémentée, car elle change la règle métier.**

### 8.3 Isolation et intégrité (TX3-RC3) : TESTÉ

| Vérification | Tests |
|---|---|
| Un groupe d'un autre administrateur n'est jamais réutilisé, même avec le même nom et le même ensemble | TX3-C3 |
| Un tiers n'accède pas au groupe | TX3-C3 : 404 |
| Les membres sont vérifiés dans le contexte de l'organisation **active** | `validateAllowedOrgs` |
| Pas de réutilisation avec un membre en plus ou en moins, ni d'un groupe archivé | TX3-C2 |
| Atomicité de la conversation et du message initial | TX3-C4b |
| Concurrence sans doublon, sur 1 et sur 2 instances | TX3-C4a, DB-RC2b |

## 9. Revue du classement des erreurs (DB-RC1)

**Forme réelle mesurée** (Prisma 5.22, PostgreSQL 18.4) : `lock_timeout` → `PrismaClientKnownRequestError`, code **P2010**, `meta = { code: "55P03", message: "ERROR: canceling statement due to lock timeout" }`.

| Erreur | Avant cette revue | Après |
|---|---|---|
| P2010 / 55P03 | 503 `DB_LOCK_TIMEOUT`, Retry-After 1 | **inchangé** |
| P2010 / 23505 (ou 23503, 40P01, 57014, 42P01) avec « lock timeout » dans le message | **503 à tort** | **422**, sans Retry-After |
| P2010 sans `meta.code`, avec le texte exact de PostgreSQL | 503 | 503 |
| P2010 sans `meta.code`, avec un texte quelconque contenant « lock timeout » | **503 à tort** | 422 |
| P2024 ; P2028 « Unable to start a transaction » | 503 `DB_POOL_EXHAUSTED`, Retry-After 2 | inchangé |
| P2028 transaction expirée | 422 | **inchangé** (préexistant, global) |
| P2010 / 40P01 (interblocage), 57014 (délai d'instruction) | 422 | **inchangé** : préexistant, devrait être réessayable, à arbitrer |
| P1001 (`KnownRequest`) | 422 | **inchangé** : préexistant, devrait être 503 |
| `PrismaClientInitializationError`, `UnknownRequestError`, `RustPanicError`, `Error` | 500 | inchangé |

**Preuves :**
- `tests/errorHandlerVerrouV1.test.mjs` (**nouveau**, unitaire, 4 tests) ;
- sonde hors base avant correction, dans `scratchpad/classement-erreurs.txt`.

## 10. Concurrence entre deux instances (DB-RC2) : TESTÉ, sans PgBouncer

| Test | Mesure |
|---|---|
| DB-RC2a | A tient le verrou du groupe ; 6 appels concurrents sur **B** → **6 × 503 `DB_LOCK_TIMEOUT`** en **1 458 ms**, Retry-After **1**. 6 attentes de verrou observées pendant (`pg_stat_activity`), **0** ensuite (connexions rendues). `GET /me` sur B pendant la contention → **200**. Reprise sur B puis A → même groupe ; **1** groupe au total. |
| DB-RC2b | 10 créations sur A et 10 sur B en même temps → **20 × 201**, **1** groupe |
| DB-RC2c | Même orphelin : 5 connexions sur A et 5 sur B en même temps → **10 × 200**, **1** organisation, **1** trace `recovered` |

**Limite :** PostgreSQL direct, sans PgBouncer ni pooler Supabase, sur une seule machine. **PgBouncer n'est pas validé.**

## 11. Commandes exactes

```text
# Banc isolé, une suite à la fois
scratchpad/e2e-isole.sh tests/e2e/<suite>.e2e.test.mjs
#   DATABASE_URL = DIRECT_URL = postgresql://isole:isole@127.0.0.1:1/isole ; SUPABASE_URL = http://127.0.0.1:1
#   SMS/e-mail en console ; clés Twilio et Resend vides ; E2E_PG_DATA neuf, supprimé après
#   node --test --test-concurrency=1 <suite>
# Instance B (dans le test DB-RC2) : node --input-type=module -e "createApp().listen(0)", même environnement, processus séparé
# Unitaires (aucune base joignable)
node --test tests/errorHandlerVerrouV1.test.mjs tests/errorCodeContract.test.mjs tests/poolSaturationV1.test.mjs tests/authShortcut.test.mjs
# Sonde de classement, hors base : node --input-type=module -e "<errorHandler sur 11 erreurs construites>"
# Git (lecture) : branch, rev-parse, status --porcelain, stash list, diff --numstat, log, show ; sha256sum
```

## 12. Résultats réels

### 12 bis. État final des suites (banc isolé, une suite à la fois, dossier PostgreSQL neuf)

**Deux passages :**
- **Passage 1** (15:14 à 15:29) : 22 suites, avec toutes les corrections de la revue **sauf** DEF-LOGOUT ;
- **Passage 2** (15:30 à 15:35) : relance, après DEF-LOGOUT, des suites qui utilisent `/auth/logout` ou que la revue concerne (`revocationSocketsV1`, `revuePostCorrectionTx1Tx3V1`, `analyseComplementaireV1`, `tx1tx3CorrectionsV1`, `mfaLogin`).

DEF-LOGOUT ne touche que la fonction `logout` : les autres suites du passage 1 ne l'appellent pas. Aucune n'a été relancée après ce changement, ce qui est une limite de la preuve.

| Suite | Passage retenu | Tests | Réussis | Échecs | Ignorés | À faire |
|---|---|---|---|---|---|---|
| `revuePostCorrectionTx1Tx3V1` (nouveau) | 2 | 10 | 10 | 0 | 0 | 0 |
| `tx1tx3CorrectionsV1` | 2 | 16 | 16 | 0 | 0 | 0 |
| `revocationSocketsV1` | 2 | 6 | 6 | 0 | 0 | 0 |
| `analyseComplementaireV1` | 2 | 15 | 15 | 0 | 0 | 0 |
| `mfaLogin` | 2 | 6 | 6 | 0 | 0 | 0 |
| `arbitragesStabilisationV1` | 1 | 18 | 18 | 0 | 0 | 0 |
| `reconciliationComptesV1` | 1 | 4 | 4 | 0 | 0 | 0 |
| `transactionsV1` | 1 | 5 | 5 | 0 | 0 | 0 |
| `revueFinaleV1` | 1 | 8 | 8 | 0 | 0 | 0 |
| `verifyEmail` | 1 | 10 | 10 | 0 | 0 | 0 |
| `otpVerification` | 1 | 10 | 10 | 0 | 0 | 0 |
| `adminUsers` | 1 | 14 | 14 | 0 | 0 | 0 |
| `adminSecurity` | 1 | 5 | 5 | 0 | 0 | 0 |
| `stabilisationV1` | 1 | 6 | 6 | 0 | 0 | 0 |
| `idempotenceV1` | 1 | 11 | 11 | 0 | 0 | 0 |
| `revueContradictoireV1` | 1 | 25 | 18 | 0 | **4** | **3** |
| `ecranDiscussionV1` | 1 | 4 | 4 | 0 | 0 | 0 |
| `realtimeStabilisation` | 1 | 7 | 7 | 0 | 0 | 0 |
| `push` | 1 | 8 | 8 | 0 | 0 | 0 |
| `pushFcmNotifications` | 1 | 8 | 8 | 0 | 0 | 0 |
| `contratClientMobileV1` | 1 | 2 | 2 | 0 | 0 | 0 |
| `syncMobileV1` | 1 | 6 | 6 | 0 | 0 | 0 |
| `calls` | 1 | 14 | 14 | 0 | 0 | 0 |

**Total e2e : 23 suites, 218 tests. Réussis : 211. Échecs : 0. Ignorés : 4. Non écrits (`todo`) : 3.**

**Échecs observés en cours de revue, puis corrigés :**

| Passage | Test | Cause | Traitement |
|---|---|---|---|
| Revue, avant les corrections | TX1-RC3a | Défaut reproduit | Corrigé |
| Revue, avant les corrections | TX1-RC1a | Infidélité du banc | Faux GoTrue corrigé |
| Passage 1 | TX1-RC4 | Mon attendu `>= 500` était une hypothèse ; le statut réel est 422 | Attendu corrigé, §13 |
| Passage 1 | `revocationSocketsV1` RV-5 | DEF-LOGOUT | Corrigé, passage 2 6/6 |

**Unitaires et intégration**, sur le code final, base réelle injoignable :

| Fichier | Résultat |
|---|---|
| `errorHandlerVerrouV1` (nouveau) | 4/4 |
| `authShortcut` | 16/16 |
| `errorCodeContract` | 14/14 |
| `poolSaturationV1` | 4/4 |
| `adminGovernance` | 9/9 |
| `adminSecurity` | 11/11 |
| `adminUsers` | 23/23 |
| `auditLot2` | 10/10 |
| `auditLot3` | 7/7 |
| `messaging.integration` | 11/11 |
| `req-v1.integration` | 50/50 |
| `stabilisationV1` | 20/20 |
| `jobs.integration` | 12 réussis, **2 ignorés** |

**Statiques :** `check`, `check:perms` et `check:fields` → OK.

**Supabase réel : aucun test. PgBouncer : aucun test. Appareil : aucun test.**

## 13. Tests réussis, en échec, ignorés et non écrits

Ces catégories sont **séparées** : « 193 tests » n'a jamais voulu dire « 193 réussis ».

| Catégorie | Détail |
|---|---|
| **Ignorés (4)**, `revueContradictoireV1` | **I4a** (arrêt après réservation de la clé), **I4b** (clé orpheline expirée), **I4c** (échec d'écriture de la réponse après création), **I7** (clé expirée après succès). Tous portent sur l'**ancien** mécanisme d'idempotence, remplacé ; leur objet est couvert par `idempotenceV1` ID-2, ID-3, ID-6 et ID-7. |
| **Non écrits, `todo` (3)**, `revueContradictoireV1`, conservés dans la liste des travaux | **W11 hors API** (révocation de rôle faite directement en base, appliquée par le filet en 60 s au plus), **W12 hors API** (suspension faite directement en base, même filet), **ANOMALIE S2** (curseur `Date.now()`, perte de messages ; étude S2 seulement, implémentation interdite) |
| Réussis et en échec | §12 bis |

**Revue des tests modifiés :**

| Test | Différence | Objectif conservé ? | Assertion affaiblie ? |
|---|---|---|---|
| `reconciliationComptesV1` RC-2 | `[['FARMER']]` → `[['BUYER']]` | Oui : contrôle du rôle restauré | Non : même égalité exacte, nouvel attendu voulu par l'arbitrage |
| `fake-gotrue` | `app_metadata` (création, lecture, mise à jour) ; portée `global` de `logout` | Fidélité à GoTrue | Sans objet : banc plus **strict** |
| `arbitragesStabilisationV1`, identité valide (`IDENTITE`) dans R3, R4, R5, R8, C1 | Ajout de prénom, nom, pays et langue | Oui : ces tests visent la règle du **rôle** | Non. **Masque-t-il un défaut ?** Non : le cas « identité absente ou invalide » est testé à part, avec un type fiable (TX1-C3a, 6 cas). |
| `arbitragesStabilisationV1` TX1-C1 | 200 → **409** | Oui : activation d'un compte en récupération | Non : devenu plus strict |
| `arbitragesStabilisationV1` TX1-R8 | Second `sync-profile` : 403 → **401** | Oui, et en plus il prouve la révocation | Non |
| `arbitragesStabilisationV1` TX3-7b | « 503 partout » → vérification corrigée | Oui | Non : plus d'exigences (autre organisation 201, `/me` 200, jamais 422) |
| `tx1tx3CorrectionsV1` | `sync-profile` réussi = **201** (et non 200) ; statut `ARCHIVED` (et non `CLOSED`, inexistant) ; garde de `grantRole` vérifiée aussi par appel direct du service | Oui | Non : erreurs de rédaction du test |
| `revuePostCorrectionTx1Tx3V1` TX1-RC4 | Ajout de `status >= 500` | Oui | Non : renforcée |

**Aucun test supprimé.** Les tests TX-1 et TX-3 sont reproductibles sur le code actuel : voir le §12 bis, une suite à la fois, avec un dossier de base neuf à chaque fois.

## 14. Modifications réalisées pendant cette revue (IMPLÉMENTÉ, TESTÉ sur le banc)

| Fichier | Lignes | Défaut corrigé |
|---|---|---|
| `backend/src/modules/auth/auth.service.js` | 395-406 | **TX1-RC3a** : profil d'un autre utilisateur Supabase → 409, trace `recovery_conflict` unique, session fermée, profil A intact |
| idem | 846-873, 965, 984 | **TX1-RC4** : `auditerDansTransaction`, un audit **strict** dans la récupération (l'échec remonte et annule l'ensemble) ; `audit()` global inchangé |
| `backend/src/shared/http/errorHandler.js` | 37-46 | **DB-RC1** : SQLSTATE `55P03` seul ; le texte exact de PostgreSQL seulement en l'absence de `meta.code` |
| `backend/src/modules/auth/auth.service.js` | `logout` | **DEF-LOGOUT** : `signOut(jeton, 'local')`, seule la session de l'appareil est fermée. Les autres appels précisaient déjà leur portée : `verifyCurrentPassword` et la suppression de compte en `local`, le changement de mot de passe en `others`, le refus de récupération en `global`. |
| `backend/tests/e2e/support/fake-gotrue.mjs` | 311-330 | **BANC-1** : portée `global` modélisée (toutes les sessions et tous les jetons de rafraîchissement) |
| `backend/tests/e2e/revuePostCorrectionTx1Tx3V1.e2e.test.mjs` | nouveau | Preuves de la revue (10 tests) |
| `backend/tests/errorHandlerVerrouV1.test.mjs` | nouveau | Classement des erreurs (4 tests) |

**Non modifiés, par décision :**
- la règle de `validateAllowedOrgs` ;
- `/auth/refresh` ;
- la traduction globale de P2028, de 40P01, de 57014 et de P1001 ;
- le verrou de `ensureBusinessConversation` (TX-2) ;
- `audit()` global.

## 15. Risques restants

| Risque | Niveau |
|---|---|
| Comptes `RECOVERY_PENDING`, rejetés ou en conflit : **aucune procédure de sortie** (§7 CONÇU) | Constat |
| **Comptes historiques réels.** L'historique du dépôt commence le 24/11/2026 (`e10e28c`). Ce que les versions antérieures ont écrit dans `user_metadata` est **inconnu**. Des orphelins légitimes sans pays ou sans nom seraient **refusés** (aucun profil) et renvoyés au support. Le pays est désormais limité à 2 lettres (avant : 2 caractères). | ANALYSÉ. Lecture de contrôle **préparée, non exécutée** : comptage des orphelins par champ présent, **sans les valeurs** (`jsonb_object_keys(raw_user_meta_data)`), soumise à autorisation (prolongement de L3). |
| Révocation `global` sur Supabase réel | ANALYSÉ |
| JWT révoqué encore accepté par PostgREST et Storage, selon les droits et les RLS | ANALYSÉ, non vérifié |
| `/auth/refresh` sans contrôle du profil | TESTÉ (constat) |
| Saturation du pool par les autres verrous (TX-2, tâches, idempotence) | Préexistant |
| Erreurs réessayables classées 422 (P2028 expirée, 40P01, 57014, P1001) | Préexistant |
| Membres retirés en silence ; réutilisation annoncée en 201 ; description ignorée | Préexistant, décision |
| `addGroupMember` et `removeGroupMember` sans verrou de création | Préexistant, ANALYSÉ |
| Profil d'un autre utilisateur : un **mauvais** mot de passe saisi pour B incrémente le compteur d'échecs du profil A, car l'identifiant ne permet pas de les distinguer avant la vérification | Préexistant, ANALYSÉ (A n'a plus d'utilisateur Supabase, il ne peut donc pas se connecter de toute façon) |
| PgBouncer, plusieurs machines, charge réelle | Non mesurés |

## 16. Décisions réservées au responsable du projet

1. **Procédure de résolution** des comptes `RECOVERY_PENDING`, rejetés et en conflit (§7) : acteur, double validation, preuves, refus, reprise.
2. **Membres non autorisés** (§8.2) : option A (recommandée), B ou C. Faut-il signaler une réutilisation (200 contre 201) et une description ignorée ?
3. **Annuaire** : faut-il une relation ou un consentement avant d'ajouter une organisation à un groupe ?
4. **`/auth/refresh`** : refuser de renouveler les jetons d'un profil absent, suspendu ou en récupération ?
5. **Classement des erreurs réessayables** (P2028 expirée, 40P01, 57014, P1001) au niveau global.
6. **Autorisation** de la lecture de contrôle des métadonnées des orphelins, puis de L3 et L4.
7. **Préproduction** : vérification réelle de la révocation, des droits PostgREST et Storage, et de PgBouncer.

## 17. Verdict final

### **CORRECTIONS COMPLÉMENTAIRES NÉCESSAIRES**

**Pourquoi ce verdict, et pas « revue conforme » :** la revue a **trouvé 4 défauts réels**, dans le périmètre de TX-1 et TX-3 ou rendus visibles par celui-ci :

| Défaut | Origine |
|---|---|
| TX1-RC3a | Conflit d'identité à la connexion, en 404 sans trace |
| TX1-RC4 | Atomicité fausse en cas d'échec d'audit |
| DB-RC1 | Classement trop large de l'erreur de verrou |
| DEF-LOGOUT | La déconnexion révoquait tous les appareils (préexistant) |

La revue a aussi relevé **une preuve insuffisante** : BANC-1, la révocation `global` n'était pas réellement exercée.

**Ces 4 défauts sont corrigés et TESTÉS sur le banc.** Restent nécessaires, et soumis à vos décisions :
- la **procédure de résolution** des comptes `RECOVERY_PENDING`, rejetés ou en conflit (§7, CONÇU), sans laquelle ces comptes restent bloqués ;
- la règle des **membres non autorisés** (§8.2, option A recommandée) ;
- le contrôle du profil dans `/auth/refresh` ;
- la vérification **réelle** sur Supabase et en préproduction : révocation, droits PostgREST et Storage, PgBouncer, métadonnées des comptes historiques.

| Élément | Statut |
|---|---|
| Corrections TX-1 et TX-3 et corrections de la revue | IMPLÉMENTÉ, TESTÉ (banc). **Rien de VALIDÉ.** |
| Procédure de résolution | CONÇU |
| Options TX3-RC2 | CONÇU |

Ce verdict **n'est ni un GO de production ni un GO de déploiement**. La stabilisation du Backend V1 ne peut pas être déclarée close tant que les décisions du §16 ne sont pas prises.
