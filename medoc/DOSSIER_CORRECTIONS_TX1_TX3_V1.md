# Dossier de preuves de correction : TX-1 et TX-3 (stabilisation V1, 27/11/2026)

**Destinataire :** responsable du projet et architecte logiciel.
**Périmètre :** Backend V1 uniquement.

**Ce qui n'a pas été fait :**
- aucune migration ;
- aucune opération sur Supabase réel ;
- aucune réparation de compte réel ;
- aucun script de purge lancé ;
- aucun déploiement ;
- aucune opération Git qui modifie l'état ;
- aucune fonctionnalité V2 à V5.

**Environnement de toutes les preuves :**
- PostgreSQL 18.4 **embarqué** (banc isolé, un dossier de données neuf par suite) ;
- **faux GoTrue** (Supabase simulé) ;
- serveur Express réel ;
- base réelle et Supabase réel rendus injoignables (`DATABASE_URL` vers `127.0.0.1:1`, `SUPABASE_URL` vers `127.0.0.1:1`).

**Aucune preuve de ce dossier ne vaut validation de production.**

Statuts : **CONÇU**, **IMPLÉMENTÉ** (local, non committé), **TESTÉ** (banc), **VALIDÉ** (réel). **Rien n'est VALIDÉ.**

---

## A. État initial : défauts reproduits avant correction

**Commande :** `scratchpad/e2e-isole.sh tests/e2e/tx1tx3CorrectionsV1.e2e.test.mjs`, sur le code d'avant cette mission, avec les mêmes tests.

**Résultat : 16 tests, 6 réussis, 10 en échec.**

| Code | Défaut constaté (mesure) | Fichier et ligne (avant) | Gravité |
|---|---|---|---|
| TX1-C1a | Un administrateur **active** un compte `RECOVERY_PENDING` (200). Il peut aussi le **suspendre** (200), ce qui permet de le réactiver ensuite. | `admin.service.js`, `updateUserStatus` | **Élevée** : compte actif sans identité ni type résolus |
| TX1-C1a | `grantRole` avec `organizationId` crée une adhésion **active** via `resolveTargetMembership`, même pour un compte en récupération | `admin.service.js`, `grantRole` | Élevée, bornée par l'exigence MFA du Super Admin |
| TX1-C1b | Un jeton obtenu **directement auprès de Supabase** (clé publique) par un compte **sans profil** ouvre `POST /auth/mfa/setup` (**200**), `POST /auth/send-otp` (**200**, envoi de SMS) et `GET /notifications` (**200**) | `middleware/auth.js` (`needsSync` accepté partout) | **Élevée** : accès sans identité résolue, et coût SMS |
| TX1-C3a | Métadonnées invalides acceptées : pays `COD` tronqué en **`CO`** (Colombie), pays absent remplacé par **`CD`**, prénom d'une lettre, nom absent, langue `de`, pays `C1` → **6/6 profils créés**, actifs | `auth.service.js`, ancien `countryCode.toUpperCase().slice(0, 2)`, défaut `'CD'` | Moyenne : données incohérentes, mauvais pays |
| TX1-C3b | Nom de coopérative « X » (1 caractère) accepté. Téléphone seul → e-mail `<uuid>@phone…`, alors que l'inscription utilise `<téléphone>@phone…`. | idem | Faible à moyenne : divergence avec l'inscription |
| TX1-C3c | E-mail déjà porté par un autre profil : erreur Prisma brute (`Unique constraint failed`), **aucune trace** | idem | Moyenne : non tracé, message interne exposé |
| TX1-C4c | Verrou de récupération tenu par une autre transaction : **422 `VALIDATION_ERROR` au bout de 5 922 ms** (transaction expirée, P2028) | `auth.service.js` (attente non bornée), `errorHandler.js` | Moyenne : faux refus définitif, connexion gardée 5 s |
| TX1-C5 | Refus `RECOVERY_PENDING` : la session Supabase ouverte par `signInWithPassword` **n'est pas révoquée** (0 révocation) | `auth.service.js`, `login` | Faible : jetons non renvoyés, mais encore valables côté Supabase |
| TX3-C4c | Verrou de groupe tenu : **422 au bout de 5 910 ms** | `messaging.service.js`, `createGroup` | Moyenne |
| TX3-7b | 10 attentes sur un même verrou → **toute l'instance en 503** : l'autre organisation 5/5, `GET /me` en 503, bob 8 × 422 | idem | **Élevée sous contention** (`connection_limit=5` en production) |
| TX3-C1 | Le commentaire affirmait qu'« un tableau stocké avec un doublon ne peut plus passer pour identique », alors que le code (`new Set`) et le test TX3-6 le traitent **comme identique** | `messaging.service.js` (commentaire) | Documentaire, contradiction |

**Déjà conformes avant cette mission (réussis sur l'ancien code) :**
- TX1-C1c : compte `RECOVERY_PENDING` refusé partout ;
- TX1-C2 : priorité des sources ;
- TX1-C4a et C4b : concurrence de `sync-profile`, profil existant ;
- TX3-C3 : isolation entre administrateurs ;
- TX3-C4a : concurrence ;
- TX3-C4b : atomicité conversation et message initial.

## B. Corrections réalisées (IMPLÉMENTÉ, non committé)

| Fichier | Lignes (après) | Modification | Raison |
|---|---|---|---|
| `backend/src/modules/auth/auth.schema.js` | 48-80 | `CHAMPS_IDENTITE` : règles **uniques** de prénom, nom, e-mail, téléphone, langue, pays et nom de coopérative, utilisées par `registerSchema` **et** par le nouveau `identiteRecuperationSchema` (69). Pays : **2 lettres A-Z** après mise en majuscules. | TX1-C3 : une seule validation, sans divergence. **Effet sur l'inscription : seul le pays est plus strict** (`C1` refusé) ; le reste est identique. |
| `backend/src/modules/auth/auth.service.js` | 56 | `emailTechnique(phone)`, utilisé par l'inscription et la récupération | TX1-C3b : même adresse technique |
| idem | 829-967 | `recupererCompteOrphelin` réécrite : identité validée (refus sans profil, trace `recovery_rejected` unique, **noms de champs seulement**) ; `cooperativeName` validé, uniquement pour COOPERATIVE_ADMIN ; conflit e-mail ou téléphone → 409 et trace `recovery_conflict` unique ; aucune valeur de secours ; attente de verrou bornée (880) | TX1-C3, C4 |
| idem | 969-975, 463, 989 | `revoquerSessionRefusee` : en cas de refus (403 ou 409) à la connexion ou à `sync-profile`, la session Supabase est fermée (`signOut(jeton, 'global')`) | TX1-C5 |
| `backend/src/middleware/auth.js` | 86-121, 125-133 | `authenticate` refuse un compte **sans profil** (403 `profileSyncRequired`) ; `authenticateSansProfil` est réservé à `/auth/sync-profile` et `/auth/logout` ; `optionalAuth` traite ce compte comme anonyme | TX1-C1, C5 : pas d'accès applicatif pour une identité non résolue |
| `backend/src/modules/auth/auth.routes.js` | 4, 58, 62 | `logout` et `sync-profile` passent par `authenticateSansProfil` | idem |
| `backend/src/modules/admin/admin.service.js` | 540-555, 310, 748 | `assertPasEnRecuperation` : 409 sur **tout changement de statut** et sur `grantRole` pour un compte `RECOVERY_PENDING`, avant même la vérification MFA | TX1-C1 |
| `backend/src/shared/verrous.js` (nouveau) | 1-23 | `borneAttenteVerrou(tx)` : `SET LOCAL lock_timeout = '1s'`, propre à la transaction et compatible avec PgBouncer en mode transaction | §4 : attente bornée, connexion rendue |
| `backend/src/shared/http/errorHandler.js` | 11-27, 37-40, `Retry-After` | P2010 / 55P03 (verrou non obtenu) → **503 `DB_LOCK_TIMEOUT`**, `Retry-After: 1` | Contention passagère, à réessayer ; ce n'est pas un refus définitif (422) |
| `backend/src/modules/messaging/messaging.service.js` | 323-345, 381, commentaire 386-389 | Règle d'identité **écrite** (doublons tolérés, membres autorisés) ; commentaire contradictoire corrigé ; attente de verrou bornée | TX3-C1, §4 |
| `backend/scripts/reconcilier-comptes.mjs` | `masquerEmail`, `masquerEmails`, sortie CLI | Adresses **masquées par défaut** dans la sortie (`a***@domaine`) ; `--emails-en-clair` pour le support ; fonction de rapport inchangée ; **lecture seule** vérifiée (aucun `create`, `update` ni `delete`) | TX1-C6 |

**Non modifiés, volontairement :**
- `ensureBusinessConversation` (verrou TX-2), les tâches planifiées et l'idempotence : leur verrouillage est hors du périmètre TX-1 et TX-3, et leur impact n'a pas été analysé ici ;
- la traduction **globale** de P2028 (transaction expirée → 422) : la changer toucherait toutes les opérations. Avec l'attente bornée, ce cas ne se produit plus pour TX-1 et TX-3 ;
- les limites du pool : **inchangées**.

**Conséquences sur le reste du Backend V1 :**
- Un appel concurrent sur la **même** clé de verrou reçoit 503 réessayable au bout d'environ 1 s, au lieu d'attendre jusqu'à 5 s puis de recevoir 422. La file hors ligne Mobile réessaie les 503 ; `createGroup` n'y passe pas, donc l'utilisateur doit renvoyer lui-même.
- Un client qui obtiendrait un jeton Supabase sans passer par l'API doit appeler `/auth/sync-profile`. Ni le Web ni le Mobile ne le font aujourd'hui : ils passent par `/auth/login`.

## C. Tests : commandes, environnement, résultats

Banc isolé, pour chaque suite :

```text
scratchpad/e2e-isole.sh <fichier>
#   DATABASE_URL = DIRECT_URL = postgresql://isole:isole@127.0.0.1:1/isole   (base réelle injoignable)
#   SUPABASE_URL = http://127.0.0.1:1                                         (Supabase réel injoignable)
#   SMS_PROVIDER = EMAIL_PROVIDER = console ; clés Twilio et Resend vides
#   E2E_PG_DATA = dossier neuf, supprimé après la suite
#   node --test --test-concurrency=1 <fichier>
```

| Type | Environnement | Commande | Résultat |
|---|---|---|---|
| **E2E, PostgreSQL isolé et faux Supabase** | banc | `tests/e2e/tx1tx3CorrectionsV1.e2e.test.mjs` (**nouveau**) | avant : **6/16** ; après : **16/16** |
| idem | banc | `tests/e2e/arbitragesStabilisationV1.e2e.test.mjs` (mis à jour) | **18/18** |
| idem, non-régression | banc | 19 autres suites (§C bis) | **0 échec** |
| **Unitaires et intégration** (sans base réelle) | Node | `node --test tests/<f>.test.mjs`, avec la base réelle injoignable | authShortcut **16/16**, errorCodeContract **14/14**, poolSaturationV1 **4/4**, adminGovernance **9/9**, adminSecurity **11/11**, adminUsers **23/23**, auditLot2 **10/10**, auditLot3 **7/7**, messaging.integration **11/11**, req-v1.integration **50/50**, stabilisationV1 **20/20**, jobs.integration **12 réussis, 2 ignorés** |
| Statiques | Node | `npm run check`, `check:perms`, `check:fields` | **OK**, **OK**, **OK** |
| **Supabase réel** | — | — | **Aucun test exécuté** (interdit dans cette mission) |
| Appareil Android | — | — | **Non exécuté** |

**Tests existants modifiés, avec justification :**

| Test | Modification | Justification |
|---|---|---|
| `arbitragesStabilisationV1`, création d'utilisateurs Supabase seuls (R3, R4, R5, R8, C1) | Ajout d'une identité **valide** (`IDENTITE`) | Ces tests portent sur la règle du **rôle**. Sans identité, ils seraient désormais refusés par la validation (TX1-C3, testée à part). |
| `arbitragesStabilisationV1` TX1-C1 | Le constat « activation 200 » devient « activation **409** » | Défaut corrigé |
| `arbitragesStabilisationV1` TX1-R8 | Le second `sync-profile` attend **401** au lieu de 403 | Le premier refus **révoque** la session (TX1-C5) : le jeton n'est plus valable |
| `arbitragesStabilisationV1` TX3-7b | Le constat « 503 partout » devient une vérification du comportement corrigé | Défaut corrigé, contre-preuve conservée dans le titre du test |
| `authShortcut` (structurel) | **Non modifié** : c'est le code qui a été adapté | Invariant de sécurité : `req.user` ne vient que de `resolveUser(token)` |

Aucune assertion n'a été affaiblie pour faire passer une correction.

## C bis. Non-régression e2e après correction (code final, banc isolé, une suite à la fois)

**Commande :** `scratchpad/e2e-isole.sh tests/e2e/<suite>.e2e.test.mjs` pour chaque suite, dans l'ordre, le 27/11/2026, de 14:42 à 15:00.

| Suite | Fin | Tests | Réussis | Échecs | Ignorés | À faire |
|---|---|---|---|---|---|---|
| `tx1tx3CorrectionsV1` | 14:43:37 | 16 | 16 | 0 | 0 | 0 |
| `arbitragesStabilisationV1` | 14:44:53 | 18 | 18 | 0 | 0 | 0 |
| `reconciliationComptesV1` | 14:45:56 | 4 | 4 | 0 | 0 | 0 |
| `transactionsV1` | 14:48:37 | 5 | 5 | 0 | 0 | 0 |
| `revueFinaleV1` | 14:49:33 | 8 | 8 | 0 | 0 | 0 |
| `mfaLogin` | 14:50:21 | 6 | 6 | 0 | 0 | 0 |
| `verifyEmail` | 14:50:59 | 10 | 10 | 0 | 0 | 0 |
| `otpVerification` | 14:51:42 | 10 | 10 | 0 | 0 | 0 |
| `adminUsers` | 14:52:18 | 14 | 14 | 0 | 0 | 0 |
| `adminSecurity` | 14:53:16 | 5 | 5 | 0 | 0 | 0 |
| `stabilisationV1` | 14:53:48 | 6 | 6 | 0 | 0 | 0 |
| `idempotenceV1` | 14:54:25 | 11 | 11 | 0 | 0 | 0 |
| `revueContradictoireV1` | 14:55:01 | 25 | 18 | 0 | 4 | 3 |
| `ecranDiscussionV1` | 14:55:47 | 4 | 4 | 0 | 0 | 0 |
| `realtimeStabilisation` | 14:56:31 | 7 | 7 | 0 | 0 | 0 |
| `revocationSocketsV1` | 14:57:03 | 6 | 6 | 0 | 0 | 0 |
| `push` | 14:57:38 | 8 | 8 | 0 | 0 | 0 |
| `pushFcmNotifications` | 14:58:20 | 8 | 8 | 0 | 0 | 0 |
| `contratClientMobileV1` | 14:59:02 | 2 | 2 | 0 | 0 | 0 |
| `syncMobileV1` | 14:59:36 | 6 | 6 | 0 | 0 | 0 |
| `calls` | 15:00:07 | 14 | 14 | 0 | 0 | 0 |

**Total : 21 suites, 193 tests, 186 réussis, 0 échec, 4 ignorés, 3 « à faire ».** Les ignorés et les « à faire » sont ceux de `revueContradictoireV1`, inchangés depuis la revue précédente (anciennes preuves d'idempotence remplacées, filet de 60 s).

**Limites de ces preuves :**
- faux GoTrue, et non Supabase ;
- PostgreSQL embarqué sans PgBouncer ;
- un seul processus Node ;
- aucune mesure sous charge réelle ;
- aucun test sur appareil.

**Incident de banc (lots précédents) :** la machine est chargée (serveurs Vite, Expo et Backend actifs). Une suite a dépassé une fois le délai de démarrage du banc. Elle a été relancée seule, avec le même code, et elle a réussi.

## D. TX-1 : preuves

Toutes ces preuves sont TESTÉES sur le banc (faux Supabase), aucune n'est validée.

| Exigence | Preuve (test) | Mesure après correction |
|---|---|---|
| Récupération sans élévation de rôle | TX1-R9 (inscription : SUPER_ADMIN, ADMIN, MODERATOR, AGRONOMIST, SUPPORT_AGENT, ACADEMIA_ADMIN → **422**) ; TX1-R4, R5 et TX1-C2 (`user_metadata.accountType = SUPER_ADMIN` ignoré ; `app_metadata` SUPER_ADMIN ignoré) | Rôles `[]` ou le type en libre-service seulement |
| Priorité des sources | TX1-C2 : `app_metadata` (BUYER) l'emporte sur l'audit (SUPPLIER) | `[['BUYER']]`, source `app_metadata` |
| `RECOVERY_PENDING` | TX1-R4, R5, R8, C4b | Profil seul, aucune organisation, une seule trace |
| **Aucune activation ni adhésion** | TX1-C1a et TX1-C1 | Activation **409**, suspension **409**, rôle via l'API refusé (MFA), via le service **409** ; statut inchangé ; connexion 403 |
| **Refus de session** | TX1-C5 ; TX1-C1b et C1c | Aucun jeton renvoyé ; `signOut(…, 'global')` appelé ; un jeton Supabase direct reçoit **403** sur `/auth/mfa/setup`, `/auth/send-otp`, `/me/push-devices`, `/notifications` et `/me` |
| Validation des données | TX1-C3a, C3b | 6 cas invalides → **403**, **aucun profil**, 1 trace qui nomme les champs (jamais `Kabila` ni `COD`) ; nom de coopérative « X » refusé ; `cooperativeName` ignoré pour BUYER ; téléphone seul → `243811112222@phone.agrikonnect.local` (règle de l'inscription) |
| Conflit d'identité | TX1-C3c | 2 essais → **409**, aucun profil, 1 trace `recovery_conflict` |
| Idempotence | TX1-R4, R6, C4b | Répétitions : 0 organisation et 0 audit de plus |
| Concurrence | TX1-R6 (10 connexions) ; TX1-C4a (2 `sync-profile`, puis login et `sync-profile`) | 1 organisation, 1 audit ; `sync-profile` 201 + 409 ; login 200 + `sync-profile` 201 |
| Verrou et pool | TX1-C4c | **503 `DB_LOCK_TIMEOUT` en 1 218 ms**, `Retry-After: 1` (avant : 422 en 5 922 ms) ; reprise 200 |
| Audit atomique | TX1-R7 (panne injectée) | Ni profil ni audit ; la reprise produit 1 audit |
| Non-régression inscription et connexion | §C bis | — |
| Réconciliation | `reconcilier-comptes.mjs` | Lecture seule vérifiée ; adresses masquées par défaut ; **non lancé sur Supabase** |

**Ordre réel de la connexion (TX1-C5)**, `auth.service.js`, fonction `login` :
1. Profil cherché par identifiant ; verrouillage temporaire ; statut hors `ACTIVE` et `RECOVERY_PENDING` → 403, avant tout mot de passe.
2. `signInWithPassword` (Supabase) : le mot de passe est vérifié, une session Supabase est ouverte, mais **pas renvoyée**. Mauvais mot de passe → 401, sans indice sur l'état du compte (TX1-R4).
3. Second facteur si la MFA est active.
4. Report de la confirmation d'adresse.
5. Profil absent → `recupererCompteOrphelin`.
6. Statut `RECOVERY_PENDING`, identité invalide ou conflit → **révocation de la session Supabase**, puis 403 ou 409.
7. Seulement ensuite : `lastLoginAt`, audit `auth.login`, et émission des jetons **dans la réponse**.

**Limite :** pendant le court intervalle entre les étapes 2 et 6, la session Supabase existe. Elle n'est jamais transmise au client, puis elle est révoquée.

## E. TX-3 : preuves

**Règle d'identité, écrite dans le code** (`messaging.service.js:323-345`, inchangée sur le fond) :
- type `GROUP` et statut `OPEN` ;
- nom sans espaces de bord, **sensible à la casse et aux espaces internes** ;
- organisation administratrice (`participantOrgIds[0]`) ;
- **ensemble** des organisations membres **autorisées**.
- La description n'en fait pas partie.

**Décision sur les doublons stockés : TOLÉRÉS** (ensemble mathématique).
- `[A, B, B]` désigne {A, B}.
- **Pourquoi :**
  - c'est le comportement du code existant (`new Set`) et du test TX3-6 ;
  - une organisation n'a ni rôle ni droit supplémentaire à être répétée ;
  - `addGroupMember` déduplique déjà.
- **Seul le commentaire a été corrigé** : il disait l'inverse. Aucune donnée n'a été lue sur Supabase, aucune n'est corrigée ni nettoyée.
- **À ARBITRER** si les doublons devaient au contraire rendre un groupe invalide.

| Exigence | Preuve | Mesure |
|---|---|---|
| Réutilisation exacte | TX3-C2 | {a,b,c} ≠ {a,b} ≠ {a,b,c,d} ; un groupe archivé (non `OPEN`) n'est pas réutilisé ; {a,c,b} = {a,b,c} |
| Doublons stockés | TX3-6 | `[A, E, E]` reconnu identique à {A, E}, aucun nouveau groupe |
| Isolation entre administrateurs | TX3-C3, TX3-3, TX3-7a | Même nom **et** même ensemble, administrateurs différents → **2 groupes**, chacun avec son administrateur ; un tiers reçoit **404** ; l'autre administrateur est servi en 43 à 324 ms pendant le verrou du premier |
| Concurrence | TX3-C4a, TX3-5 | 10 appels par cas : mêmes membres → 1 ; ordres différents → 1 ; membres différents → 2 ; administrateurs différents → 2 ; tous 201 |
| Atomicité conversation et message | TX3-C4b | Échec injecté du message initial → **0** conversation enregistrée ; la reprise crée la conversation avec 1 message |
| Verrou borné | TX3-C4c | **503 `DB_LOCK_TIMEOUT` en 1 031 ms** (avant : 422 en 5 910 ms) ; autre administrateur 201 pendant le verrou ; reprise sans doublon |
| Pool | TX3-7b | Après correction : l'autre organisation **5/5 en 201**, `GET /me` **200**, bob 503 réessayable ou 201, **aucun 422**, aucun doublon. Avant : 5/5 en 503, `GET /me` en 503, 8 × 422. |

**Préexistant, non modifié (décision métier) :** `validateAllowedOrgs` **retire en silence** les membres non autorisés (inconnus, supprimés, ou d'un autre pays pour un non-administrateur). L'identité porte donc sur l'ensemble **autorisé**, et le créateur n'est pas averti.

## F. Risques résiduels et statuts

| Élément | Statut | Reste à faire |
|---|---|---|
| Interdiction d'activer un compte `RECOVERY_PENDING` | IMPLÉMENTÉ, TESTÉ | **Procédure de résolution** (qui confirme le type, avec quelle preuve, par quel écran) : **CONÇU seulement**, décision métier |
| Comptes sans profil sans accès applicatif | IMPLÉMENTÉ, TESTÉ | Vérifier sur Supabase réel qu'aucun parcours client ne dépend d'un accès sans profil (ANALYSÉ : aucun appel à `sync-profile` dans le Web ni le Mobile) |
| Validation de l'identité à la récupération | IMPLÉMENTÉ, TESTÉ | Les **orphelins anciens** dont les métadonnées sont incomplètes n'obtiendront **aucun profil** et devront passer par le support. Leur nombre est inconnu (L3 non autorisée). |
| Pays : 2 lettres A-Z, aussi à l'inscription | IMPLÉMENTÉ, TESTÉ | Pas de contrôle par la liste ISO ni par la table `Country` : décision, car cela toucherait aussi l'inscription |
| Révocation de session au refus | IMPLÉMENTÉ, TESTÉ (faux GoTrue) | `signOut('global')` sur Supabase réel : non vérifié |
| `app_metadata` et format du téléphone GoTrue (sans « + ») | ANALYSÉ | À valider sur Supabase |
| Attente de verrou bornée (1 s), TX-1 et TX-3 | IMPLÉMENTÉ, TESTÉ | Sous PgBouncer réel : non mesuré. Pour les autres verrous (TX-2, tâches, idempotence), la saturation du pool reste possible. |
| P2028 (transaction expirée) → 422 ailleurs | Inchangé | Décision : la correction globale toucherait toutes les opérations |
| Trace de refus unique par compte | IMPLÉMENTÉ, TESTÉ | Un nouveau refus pour d'autres champs, plus tard, n'est pas retracé : choix de non-répétition |
| Membres non autorisés retirés en silence | Préexistant, ANALYSÉ | Décision métier |
| Rien n'est VALIDÉ en production | — | Préproduction autorisée nécessaire |

## G. Verdict

**CORRECTIONS PARTIELLES.** La non-régression est complète et sans échec (§C bis : 186 réussis sur 193, 0 échec).

**Corrigé et testé sur le banc :**
- tous les défauts démontrés de TX-1 et TX-3 de cette mission : activation interdite, accès sans profil fermé, validation unique, conflit tracé, révocation de session, verrou borné, contradiction TX-3 levée ;
- les cas déjà conformes sont prouvés.

**Ce qui empêche de déclarer les corrections terminées :**
- la **procédure de résolution** des comptes `RECOVERY_PENDING` n'existe pas : seul l'état bloqué est garanti ;
- **aucune vérification sur Supabase réel** : `app_metadata`, révocation `global`, format du téléphone, PgBouncer ;
- la saturation du pool par d'autres verrous (hors TX-1 et TX-3) reste possible.

Ce verdict n'est **ni un GO de déploiement ni une validation de production**.
