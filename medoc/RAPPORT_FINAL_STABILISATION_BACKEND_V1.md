# Rapport final de stabilisation : Backend V1 (audit contradictoire, réconciliation des 5 rapports)

**Date de référence :** 27/11/2026.
**Destinataire :** responsable du projet.
**Périmètre :** Backend V1.

**Ce qui n'a pas été fait :**
- aucune migration, aucune opération sur Supabase réel ;
- aucune modification Web ni Mobile ;
- aucun commit, push, fusion ni changement de branche.

**Statuts utilisés :**
- OBSERVÉ ;
- IMPLÉMENTÉ ;
- TESTÉ ;
- TESTÉ MULTI-PROCESSUS ;
- CONFIRMÉ LOCALEMENT ;
- ANALYSÉ ;
- BLOQUÉ ;
- PRÉEXISTANT ;
- HORS PÉRIMÈTRE.

**Rien n'est VALIDÉ EN PRÉPRODUCTION ni EN PRODUCTION.**

---

## A. Résumé exécutif

**État initial :** les corrections TX-1, TX-3 et D1 à D6 étaient en place (local, non committé). D7 était bloqué. 19 risques ouverts ou acceptés.

**Constats de cette mission :**
- les **corrections antérieures sont intactes**, et les cinq rapports concordent avec le code (écarts mineurs de numéros de ligne seulement) ;
- deux défauts sont **reproduits puis corrigés** :
  - **R-12** : le verrou TX-2 n'était pas borné (6 988 ms d'attente, épuisement du pool) ;
  - **R-20** : régression de `messaging.integration`, introduite par ce même correctif puis corrigée dans la mission ;
- un test est **fiabilisé** : S2-c3, course dans le test lui-même ;
- la **cause du symptôme S2-d est isolée** par un test déterministe (S2-X5) : rétention de la borne `xmin` par une transaction ouverte, c'est-à-dire un **retard et non une perte** ;
- **R-04**, rejeu TOTP, est **reproduit** mais **non corrigé** : il faut un arbitrage d'ergonomie ;
- **R-13** (OpenAPI) et **R-14** (D7) restent **bloqués**, faute d'autorisation ou d'accès.

**Verdict : CORRECTIONS PARTIELLES — RISQUES RESTANTS** (voir §15). Ce n'est pas un feu vert pour la production.

## B. État Git

| Élément | Début de mission (18:31) | Fin |
|---|---|---|
| Chemin | `D:\AGRIKONNECT\Soupabase\Nouveau dossier\V1\agrikonnect-africa-final` | idem |
| Branche, `HEAD` | `feature/push-fcm`, `0676118` | inchangés |
| `git status --porcelain` | 125 entrées ; rien d'indexé ; aucun remisage | voir §G bis |
| Écart avec la fin du mandat précédent | **aucun** (empreintes SHA-256 de tous les fichiers suivis et non suivis comparées) | — |
| 7 fichiers protégés | `0e26aad8d0cf`, `37561313d34b`, `d6498d99ad29`, `c587ad02e3a8`, `2a181a93de82`, `60a777a7252a`, `b7c55adf9886` | identiques |
| Opérations Git | Aucune écriture (lecture seule : `status`, `diff`, `log`, `rev-parse`, `branch`, `stash list`) | — |

**Fichiers modifiés par cette mission :**

| Fichier | Nature |
|---|---|
| `backend/src/shared/conversations.js` | Suivi, intact avant cette mission : attente bornée TX-2 (R-12) |
| `backend/src/shared/verrous.js` | Créé au lot TX-1/TX-3 : `$executeRaw` sans interpolation (R-20), commentaire de portée |
| `backend/tests/e2e/curseurStableS2Dossier.e2e.test.mjs` | Suivi, intact : course S2-c3 corrigée ; diagnostic S2-d ajouté, assertions inchangées |
| `backend/tests/errorHandlerVerrouV1.test.mjs` | Test de non-dérive de la valeur littérale de `lock_timeout` |
| `backend/tests/e2e/groupesD2D3D4V1.e2e.test.mjs` | Assertion de non-divulgation D2-b et D2-c rendue précise : faux positif `/SN/i` sur des ULID ; assertion non affaiblie |
| `backend/tests/e2e/missionFinaleRisquesV1.e2e.test.mjs` | Nouveau : R-12, R-04, R-16 |
| `backend/tests/e2e/curseurStableS2DeterministeV1.e2e.test.mjs` | Nouveau : S2-X1 à X7 |
| `backend/tests/errorNonDivulgationProductionV1.test.mjs` | Nouveau : R-10 |
| `docs/AUDIT_SUPABASE_READONLY_SCOPE_V1.md` | Plan d'accès révisé (R-14) |
| `docs/REGISTRE_RISQUES_BACKEND_V1_TX1_TX3.md` | Version 2 |
| `docs/RAPPORT_FINAL_STABILISATION_BACKEND_V1.md` | Nouveau (ce rapport) |

## C. Réconciliation des cinq rapports

| Rapport | Constats confirmés | Contredits ou écarts | Limites |
|---|---|---|---|
| 1. `POST_CORRECTION_TX1_TX3_BACKEND_V1.md` | Fonctions, routes et comportements présents (vérifiés par `grep` et par tests) ; 125 entrées Git | Lignes `auth.service.js` 395, 573 et 900 décalées d'une unité (394, 574, 901), à cause de l'ajout de `porteeRevocation` après rédaction ; **« Les autres verrous… non modifiés » :** la mission corrige TX-2 (R-12) | — |
| 2. `MATRICE_DECISIONS_D1_D7_BACKEND_V1.md` | D1 à D6 : code présent, tests rejoués (§G) ; D7 bloqué | Mêmes écarts de lignes | — |
| 3. `PREUVES_TESTS_TX1_TX3_V1.md` | 30 suites à 0 échec rejouées, même résultat (§G) | `messaging.integration` 11/11 annoncé : **vrai pour le code de ce rapport**, faux après le correctif R-12 de cette mission (R-20), puis rétabli | Diagnostics datés de la passe précédente |
| 4. `AUDIT_SUPABASE_READONLY_SCOPE_V1.md` | Blocage confirmé : rôle `postgres` et clé de service seulement | **La proposition `pg_read_all_data` est trop large** : remplacée par des vues agrégées ciblées (§K) | Aucun accès réel |
| 5. `REGISTRE_RISQUES_BACKEND_V1_TX1_TX3.md` | R-01 à R-19 relus un à un | R-12 « préexistant, analysé » → **reproduit et corrigé** ; R-04 « analysé » → **reproduit** ; R-01 « aucune route ne modifie » → confirmé, mais **aucune protection en base** et approbations anonymisées par `SetNull` | Voir le registre v2 |

### Matrice de concordance

| Élément | Rapports | Code réel | Test (cette mission) | Statut |
|---|---|---|---|---|
| TX-1 | 1, 2, 3 | Présent (`recupererCompteOrphelin`, collision RC3a, audit strict) | `tx1tx3CorrectionsV1`, `revuePostCorrectionTx1Tx3V1`, `arbitragesStabilisationV1` | **Confirmé** |
| TX-3 | 1, 2, 3 | Présent (`cleVerrouGroupe`, `modifierMembresGroupe`) | `groupesD2D3D4V1` (multi-processus), `tx1tx3`, `arbitrages` | **Confirmé** |
| D1 | 1, 2, 3 | Présent (`recuperation.service.js`, routes 132-162) | `recuperationRefreshD1D5V1` D1-1 à D1-10 | **Confirmé** |
| D2 | 1, 2, 3 | Présent (`messaging.service.js:366-376`) | D2-a à D2-d, R16 | **Confirmé** |
| D3 | 1, 2, 3 | Présent (`messaging.routes.js:66-77`) | D3-a à D3-c (multi-processus) | **Confirmé** |
| D4 | 1, 2, 3 | Règle existante | D4 | **Confirmé** |
| D5 | 1, 2, 3 | Présent (`refusAccesProfil`, refresh, connexion) | D5-1 à D5-3, `adminUsers` | **Confirmé** |
| D6 | 1, 2, 3 | Présent (`errorHandler.js:26-128`) | 34 + 5 + 4 + 14 + 3 tests unitaires | **Confirmé** |
| D7 | 4 | — | — | **Bloqué** |
| R-01 à R-19 | 5 | Revue individuelle | Registre v2 | Voir §H |

## D. Décisions D1 à D7 (maintenues, non réouvertes)

| Décision | Code | Test | État final | Limite |
|---|---|---|---|---|
| D1 (A) | `recuperation.service.js` ; `auth.service.js` (registre, demande) | D1-1 à D1-10 | TESTÉ (local) | Registre dans `audit_logs` (R-01) ; R-03 |
| D2 (B) | `createGroup` | D2-a à d, R16 | TESTÉ | Affichage client (R-05) |
| D3 (A) | Route des groupes | D3-a à c | TESTÉ MULTI-PROCESSUS | — |
| D4 (A) | `validateAllowedOrgs` (inchangé) | D4 | TESTÉ | — |
| D5 (A) | `refusAccesProfil`, `refresh`, `login` | D5-1 à 3 | TESTÉ | GoTrue réel |
| D6 (A) | `errorHandler.js` | Unitaires D6, production | TESTÉ EN ISOLATION | — |
| D7 (C) | Documentation | — | BLOQUÉ | Accès en lecture seule à fournir |

## E. Corrections réalisées

### E.1 R-12 : verrou TX-2 non borné (`ensureBusinessConversationDetaille`)

- **Cause.** `pg_advisory_xact_lock` sans `lock_timeout` : un appel concurrent attend la libération du verrou en gardant sa connexion ; le délai Prisma de 5 s n'interrompt pas l'attente.
- **Reproduction avant correction** (`missionFinaleRisquesV1`) :
  - R12-1 : 503 `DB_TRANSACTION_TIMEOUT` au bout de **6 988 ms** ;
  - R12-2 : 10 attentes → 8 × `DB_TRANSACTION_TIMEOUT`, 1 × `DB_POOL_EXHAUSTED`, 1 × 201.
- **Correction.** `backend/src/shared/conversations.js` : `await borneAttenteVerrou(tx);` avant le verrou, comme TX-1 et TX-3, avec import de `./verrous.js`. Aucun autre changement.
- **Après correction :**
  - R12-1 : 503 `DB_LOCK_TIMEOUT` en **1 140 ms**, puis reprise 201, rejeu 200, **1** seul fil ;
  - R12-2 : 10 × 503 `DB_LOCK_TIMEOUT`, `GET /me` 200 pendant la contention, 7 attentes de verrou pendant, **0** ensuite.
- **Non-régression :** `transactionsV1` TX-2 (30 ouvertures simultanées → 1 fil) : voir §G.
- **Effet de bord :** sous une contention de plus de 1 s sur un **même** sujet, un appel reçoit 503 réessayable au lieu d'attendre.

### E.2 R-20 : régression unitaire introduite par E.1

- **Cause.** Le faux client Prisma des tests unitaires (`tests/helpers/fakePrisma.mjs`) ne fournit pas `$executeRawUnsafe`. Le chemin TX-2 y passe, d'où `messaging.integration` à **2/11**.
- **Correction.** `borneAttenteVerrou` utilise `` tx.$executeRaw`SET LOCAL lock_timeout = '1s'` ``, un gabarit sans interpolation (`SET` n'accepte pas de paramètre lié), ce qui évite aussi l'API « Unsafe ».
- **Test de non-dérive ajouté :** la valeur littérale doit être égale à `DELAI_ATTENTE_VERROU`.
- **Résultat :** `messaging.integration` 11/11 ; `errorHandlerVerrouV1` 5/5.

### E.3 S2-c3 : course dans le test

- **Cause, démontrée par la trace « fin is not a function » :** la pause fixe de 50 ms précède l'affectation de `fin` sous charge.
- **Correction.** Le test attend une promesse résolue **quand la transaction de lecture a pris son verrou**. Assertion inchangée.

## F. Corrections non réalisées

### F.1 R-13 : contrat OpenAPI

Le motif est l'autorisation requise (voir le §I).

### F.2 R-04 : rejeu TOTP

**Constat reproduit :** le même code est accepté pour `grantRole`, deux fois, puis pour la connexion, car `WINDOW = 1` et aucun dernier pas n'est mémorisé.

**Correctif possible sans migration :**
- mémoriser le **pas TOTP** du dernier code accepté dans `mfa_secrets.lastUsedAt`, par une écriture conditionnelle (`updateMany … where lastUsedAt < début du pas`) ;
- refuser tout code dont le pas est inférieur ou égal ;
- garder les codes de secours à usage unique.

**Impact :**
- un utilisateur ne peut plus enchaîner deux opérations MFA dans le même pas : connexion puis attribution de rôle, ou deux approbations D1 consécutives. Il doit attendre le code suivant, jusqu'à 30 s ;
- des tests existants enchaînent deux saisies MFA avec le même code, par exemple les approbations D1 successives d'un même administrateur, ou la connexion suivie d'une opération sensible. Ils devraient être adaptés ; ils n'ont **pas été dénombrés**.

**Décision requise :** choix entre ergonomie et sécurité.

### F.3 R-03 : comptes rejetés ou en conflit (scénarios ; aucune procédure inventée)

| Cas | État en base | Trace | Reprise possible aujourd'hui | Risque d'usurpation |
|---|---|---|---|---|
| Identité invalide à la récupération (pays, nom, langue…) | Aucun profil | `auth.profile.recovery_rejected` (champs seulement) | **Non**, sauf correction des `user_metadata` côté Supabase par un tiers privilégié | Moyen si un agent corrige les métadonnées sans preuve |
| E-mail ou téléphone déjà portés par un autre profil (B contre A) | Aucun profil pour B ; A intact | `auth.profile.recovery_conflict` | **Non** | **Élevé** : une fusion mal faite donnerait à B le compte de A |
| Orphelin applicatif (profil A sans utilisateur Supabase) | Profil A | Aucune | Non traité | — |

**Options à arbitrer :**
- (a) correction contrôlée des métadonnées par le support avec la double approbation D1 ;
- (b) suppression de l'utilisateur Supabase orphelin, puis réinscription ;
- (c) laisser bloqué.

**Aucune option n'est implémentée.**

### F.4 R-09 : matrice de rejeu des mutations (code relu, non modifié)

| Mutation | Peut être rejouée ? | Idempotence | Risque de doublon | Preuve |
|---|---|---|---|---|
| `POST /farms`, `/plots`, `/plots/:id/history`, `/productions` | Oui (file hors ligne, Mobile) | **Clé `Idempotency-Key`**, transaction (`idempotenceTransactionnelle`) | Nul (même clé) | `idempotenceV1` 11/11 |
| `POST /messaging/conversations/:id/messages` | Oui | `localTempId` (même expéditeur, même fil) | Nul si le client l'envoie | `syncMobileV1` SM-2 |
| `POST /messaging/groups` | Oui | Identité du groupe (D3) | Nul (réutilisation, 200) | D3-c (multi-processus) |
| `POST /messaging/conversations` | Oui | Sujet et participants (TX-2) | Nul | `transactionsV1` TX-2 |
| Ajout et retrait de membre | Oui | Sans effet si rejoué (TX3-M4) | Nul | TX3-M4 |
| `PATCH /me`, `PATCH /organizations/:id` | Oui (file hors ligne) | Même corps, même état (la clé envoyée par le client est **ignorée** par le serveur) | Nul ; dernier écrivain gagnant | `offline-writes` (garde de conflit côté client) |
| `POST /admin/recoveries/:id/approvals` | Oui | Répétition → 409 | Nul | D1-2, D1-3 |
| `POST /auth/register` | Oui | Doublon refusé (Supabase et unicité) | Nul | — |
| `POST /me/push-devices` | Oui | Remplacé par `installationId` | Nul | `push` |
| **Autres écritures** (vérifications, sols, médias, notifications…) | Possible | **Non analysé** dans cette mission | **Inconnu** | — |

Il serait nécessaire d'appliquer l'en-tête `Idempotency-Key` côté serveur aux autres créations. C'est une **décision de contrat**, et une mission distincte.

### F.5 R-19 et R-02 : réglage réel de GoTrue

Bloqués par l'environnement (§K.2).

## G. Résultats des tests

Voir le **§G bis** en fin de document (généré à partir des journaux de la passe finale).

## H. Registre R-01 à R-19

Intégral et actualisé dans [REGISTRE_RISQUES_BACKEND_V1_TX1_TX3.md](REGISTRE_RISQUES_BACKEND_V1_TX1_TX3.md) (version 2), avec R-20 et R-21.

## I. Contrat Backend et OpenAPI (R-13), audit exact, AUCUNE modification

**Commandes :**
- `npm run check:mounts` : sortie 1 ;
- `node scripts/check-mounts.mjs --dump` : lecture seule.

**Implémentées sans contrat (10)**, `GET /api/v1/docs` étant classé en infrastructure :
- `GET /admin/recoveries/:id`, `POST /admin/recoveries/:id/approvals`, `POST /admin/recoveries/:id/refusal` (D1, ce lot) ;
- `GET /calls/eligible`, `GET /calls/history` ;
- `GET /me/export` ;
- `GET /messaging/conversations/:id/peers` ;
- `GET /public/organizations/:slug` ;
- `POST /notifications/register-token`, `POST /notifications/send-test`.

**Documentées sans implémentation (260)**, par préfixe : modules V2 à V5 retirés.
- Exemples : `geospatial` 21, `ai` 13, `projects` 11, `orders` 10, `listings` 9, `agronomic-ranges` 9, `public-api` 9, `sms` 8, `plots` 8 (dont les sous-modules V3), `investment` 8.
- Liste complète : `scratchpad/m3/mounts-dump.txt`.

**Diff proposé, NON appliqué** (extrait pour les routes D1, à ajouter sous `paths` dans `src/docs/openapi.json`) :

```json
"/api/v1/admin/recoveries/{id}": {
  "get": { "tags": ["admin"], "summary": "Dossier de récupération D1 (SUPER_ADMIN + MFA)", "security": [{ "bearerAuth": [] }],
    "responses": { "200": { "description": "Statut, demande, approbations du cycle" }, "403": { "description": "Rôle ou preuve MFA manquants" }, "404": { "description": "Compte introuvable" } } }
},
"/api/v1/admin/recoveries/{id}/approvals": {
  "post": { "tags": ["admin"], "summary": "Approbation D1 (deux SUPER_ADMIN distincts)", "security": [{ "bearerAuth": [] }],
    "requestBody": { "required": true, "content": { "application/json": { "schema": { "type": "object", "additionalProperties": false,
      "required": ["mfaCode", "accountType", "preuves", "motif"],
      "properties": { "mfaCode": { "type": "string" }, "accountType": { "type": "string", "enum": ["FARMER", "COOPERATIVE_ADMIN", "AGRICULTURAL_COMPANY", "BUYER", "SUPPLIER", "TRANSPORTER", "INVESTOR"] },
        "cooperativeName": { "type": "string" }, "preuves": { "type": "object", "required": ["canal", "reference"], "properties": { "canal": { "enum": ["EMAIL", "PHONE"] }, "reference": { "type": "string" } } }, "motif": { "type": "string" } } } } } },
    "responses": { "200": { "description": "EN_ATTENTE_SECONDE_APPROBATION ou RESOLU" }, "401": { "description": "Code MFA invalide" }, "403": { "description": "Rôle, MFA ou preuve d'identité insuffisants" }, "409": { "description": "Déjà traité, même administrateur, proposition divergente, conflit" }, "422": { "description": "Corps invalide (type incohérent, organizationId interdit)" }, "503": { "description": "Verrou occupé (Retry-After)" } } }
},
"/api/v1/admin/recoveries/{id}/refusal": {
  "post": { "tags": ["admin"], "summary": "Refus D1 (clôt le cycle)", "security": [{ "bearerAuth": [] }],
    "requestBody": { "required": true, "content": { "application/json": { "schema": { "type": "object", "required": ["mfaCode", "motif"], "properties": { "mfaCode": { "type": "string" }, "motif": { "type": "string" } } } } } },
    "responses": { "200": { "description": "REFUSE" }, "401": { "description": "Code MFA invalide" }, "403": { "description": "Rôle ou preuve MFA manquants" }, "409": { "description": "Compte déjà traité" } } }
}
```

**À prévoir aussi :** le contrat de `POST /messaging/groups` (200 et 201, `reused`, `partial`, `rejectedParticipantOrgIds`) et les codes 503 d'infrastructure (D6).

**Conséquences :**
- ajouter les 10 routes manquantes ramène l'écart « implémentation sans contrat » à 0 ;
- retirer les 260 opérations fantômes est une **décision de contrat** distincte, que je ne recommande pas sans revue des consommateurs (Web, Mobile, partenaires) ;
- `check:mounts` resterait en échec tant que ces 260 opérations demeurent.

**Autorisation attendue.**

## J. S2 : curseur, pagination et courses

| Élément | Statut | Preuve |
|---|---|---|
| S2-c3 (course du test) | **Résolu** (test) | Trace « fin is not a function », cause démontrée, attente d'un signal réel |
| S2-d (« 200 perdues » une fois) | **Cause isolée, non résolue au niveau du produit** | S2-X5 (déterministe) : une transaction d'écriture **ouverte**, même sur une autre table, retient `pg_snapshot_xmin`. Les lignes validées après elle **ne sont pas livrées tant qu'elle reste ouverte (0/50)**, puis **toutes, une fois (50/50)**. S2-d s'arrêtait sans attendre que la borne dépasse la dernière écriture. Diagnostic ajouté à S2-d en cas de perte (borne, xid maximal, transactions ouvertes). |
| Pages consécutives et même xid | TESTÉ | S2-X1 : 105/105 en 16 pages, ordre strict |
| Limites | TESTÉ | S2-X2 |
| Visibilité (non validée, annulée) | TESTÉ | S2-X3, S2-X4 |
| Insertions entre deux pages | TESTÉ | S2-X6 (borne figée : hors du tirage en cours, livrées au suivant) |
| Charge reproductible (graine fixe) | TESTÉ | S2-X7 : 300/300, 0 doublon, avec une vidange qui attend la borne |
| Algorithme | **Inchangé** (implémentation S2 interdite) | — |

**Conséquence pour une future implémentation :**
- le client doit considérer un tirage comme incomplet tant que la borne n'a pas dépassé ses propres écritures. Il faut aussi surveiller les transactions longues : alerte sur `age(backend_xid)`, et `idle_in_transaction_session_timeout` (dossier S2, §8) ;
- tests à reprendre : S2-X1 à X7.

## K. D7 : audit Supabase

### K.1 Statut

**Non exécuté. BLOQUÉ.**
- Accès disponibles : rôle `postgres` et clé de service, tous deux non utilisés.
- Aucune connexion, aucune lecture de secret.
- Le plan d'accès est **révisé** : pas de `pg_read_all_data`, vues agrégées `audit.*` ciblées, `SELECT` sur les catalogues nécessaires, rôle en `default_transaction_read_only`.
- Détail dans [AUDIT_SUPABASE_READONLY_SCOPE_V1.md](AUDIT_SUPABASE_READONLY_SCOPE_V1.md), §2 et §3 bis.

### K.2 Faux GoTrue et GoTrue réel (R-19)

| Comportement | Faux GoTrue (banc) | GoTrue réel | Validation en préproduction |
|---|---|---|---|
| Confirmation d'adresse à la connexion | **Automatique par défaut** (`setAutoConfirmOnLogin`) | Dépend du réglage « Confirm email » du projet (inconnu) | Lire le réglage ; se connecter avec une adresse non confirmée |
| Refus d'une adresse non confirmée | Optionnel (`exigerConfirmationEmail`) | `email_not_confirmed` si le réglage est actif | Idem |
| `signOut(jeton, 'global')` | Toutes les sessions et tous les jetons de rafraîchissement de l'utilisateur (modélisé au lot de revue) | Documenté identique | Deux sessions : révoquer, puis vérifier `getUser` et le rafraîchissement |
| `signOut(jeton, 'local')` | Le seul jeton présenté | La session du jeton | Idem |
| `getUser` après révocation | 401 | Refus attendu (session supprimée), **non vérifié** | Idem |
| Téléphone | Tel que fourni | Sans « + » (ANALYSÉ) | Créer un compte téléphone |
| `app_metadata` à la création | Fusionné | Supporté par l'API d'administration | Créer, puis lire |

## L. Risques non résolus, par priorité

| Priorité | Risque |
|---|---|
| **P0** | Aucun défaut critique **démontré** dans le périmètre testé localement. Mais la configuration réelle (R-10, R-14, R-19) n'est pas vérifiée : à traiter **avant** toute mise en production. |
| **P1** | R-04 (rejeu TOTP) ; R-09 (écritures sans idempotence côté serveur) ; R-03 (comptes bloqués sans issue) ; R-01 (registre D1 sans protection en base) ; R-21 (borne S2) |
| **P2** | R-13 (OpenAPI) ; R-05 (affichage client) ; R-15 (préproduction) ; R-18 (comptes historiques) |

## M. Décisions restant à prendre

D1 à D7 ne sont pas réouvertes. Il reste :

1. **R-04** : activer l'anti-rejeu TOTP (sécurité), avec une attente entre deux saisies MFA (ergonomie) ?
2. **R-13** : autoriser l'ajout au contrat OpenAPI des 10 routes manquantes. Faut-il traiter les 260 opérations V2 à V5 ?
3. **R-03** : option (a), (b) ou (c) pour les comptes rejetés ou en conflit.
4. **R-09** : étendre l'en-tête `Idempotency-Key` côté serveur à d'autres créations (contrat client et serveur).
5. **R-14** : créer le rôle d'audit et les vues agrégées, puis autoriser D7.
6. **R-01** : planifier une table dédiée aux dossiers de récupération (migration).

## N. Missions suivantes recommandées (non exécutées)

1. **Contrats et OpenAPI** : routes manquantes, réponses D2 et D3, codes 503 de D6.
2. **Sécurité MFA et TOTP** : anti-rejeu, après la décision R-04.
3. **Retries et idempotence** : en-tête `Idempotency-Key` côté serveur, et analyse des écritures non couvertes.
4. **Verrous et saturation** : revue des transactions longues, `idle_in_transaction_session_timeout`.
5. **S2** : implémentation autorisée, avec S2-X1 à X7 comme base de tests.
6. **Web et Mobile D2 et D3**, en implémentations natives distinctes. Spécification :

| Situation | Réponse Backend | Comportement client attendu |
|---|---|---|
| Tous les participants valides | 201, `reused: false`, `partial: false` | Confirmation de création |
| Participants partiellement invalides | 201 (ou 200), `partial: true`, `rejectedParticipantOrgIds` | Avertissement : « N participants n'ont pas été retenus », membres réels affichés |
| Aucun participant valide | 403, aucun groupe | Erreur compréhensible, sélection conservée |
| Liste mal formée | 422 | Validation du formulaire |
| Participants dupliqués | Dédupliqués | Aucun doublon affiché |
| Groupe créé | 201, `reused: false` | « Groupe créé » |
| Groupe existant réutilisé | 200, `reused: true` | « Groupe existant ouvert » (la nouvelle description n'est pas appliquée) |

7. **Audit Supabase D7**, après la création du rôle.
8. **Préproduction GoTrue et PgBouncer**. Tests à mener :
   - pooler de transaction (6543) et pooler de session (5432) ;
   - verrous transactionnels sous pooler ;
   - saturation à `connection_limit=5` ;
   - deux instances ou plus sur deux machines ;
   - retries et `Retry-After` ;
   - révocation GoTrue ;
   - confirmation d'adresse ;
   - latence réelle ;
   - borne S2 sous transactions longues.
9. **Validation de déploiement** :
   - `NODE_ENV=production` et `PUBLIC_WEB_URL` ;
   - absence de pile dans les réponses ;
   - secrets hors du dépôt.

## 15. Verdict

### **CORRECTIONS PARTIELLES — RISQUES RESTANTS**

- **Réalisé :** les corrections autorisées et démontrées (R-12, R-20, S2-c3) sont faites et testées localement ; les corrections antérieures sont intactes.
- **Restant :**
  - risques P1 ouverts, qui attendent une décision (R-04, R-09, R-03, R-01) ;
  - accès manquant (D7) ;
  - contrat OpenAPI non autorisé ;
  - environnement de préproduction absent.

**Ne sont pas déclarés :**
- feu vert pour la production ;
- sécurité réelle validée ;
- conformité de Supabase ;
- GoTrue ou PgBouncer validés ;
- Backend V1 entièrement stabilisé.

---

## G bis. Résultats des tests (générés à partir des journaux)

**Environnement :**
- Windows 11, Node 26.13.0, Prisma 5.22.0 ;
- PostgreSQL **18.4 embarqué**, un dossier de données neuf par suite ;
- **faux GoTrue** ;
- base réelle et Supabase réel injoignables : `DATABASE_URL` et `DIRECT_URL` vers `postgresql://isole:isole@127.0.0.1:1/isole`, `SUPABASE_URL` vers `http://127.0.0.1:1` ;
- SMS et e-mail en console.

**Commande pour chaque suite e2e :**

`E2E_PG_DATA=<neuf> node --test --test-concurrency=1 tests/e2e/<suite>.e2e.test.mjs`

**Passe finale :** du 2026-11-27 18:42:57 au 2026-11-27 19:09:23. Une suite relancée après une correction de test est indiquée « relance (code final) ».

| Suite | Source | Fin | Durée | Code de sortie | Tests | Réussis | Échecs | Ignorés | À faire |
|---|---|---|---|---|---|---|---|---|---|
| `missionFinaleRisquesV1` | relance (code final) | 19:11:27 | 73 s | 0 | 4 | 4 | 0 | 0 | 0 |
| `curseurStableS2DeterministeV1` | passe finale | 18:45:08 | 56 s | 0 | 7 | 7 | 0 | 0 | 0 |
| `recuperationRefreshD1D5V1` | passe finale | 18:46:01 | 53 s | 0 | 13 | 13 | 0 | 0 | 0 |
| `groupesD2D3D4V1` | relance (code final) | 19:13:31 | 62 s | 0 | 13 | 13 | 0 | 0 | 0 |
| `auditTransactionnelV1` | passe finale | 18:47:03 | 26 s | 0 | 1 | 1 | 0 | 0 | 0 |
| `revuePostCorrectionTx1Tx3V1` | passe finale | 18:48:09 | 66 s | 0 | 10 | 10 | 0 | 0 | 0 |
| `tx1tx3CorrectionsV1` | passe finale | 18:49:08 | 59 s | 0 | 16 | 16 | 0 | 0 | 0 |
| `arbitragesStabilisationV1` | passe finale | 18:50:17 | 69 s | 0 | 18 | 18 | 0 | 0 | 0 |
| `reconciliationComptesV1` | passe finale | 18:51:13 | 56 s | 0 | 4 | 4 | 0 | 0 | 0 |
| `transactionsV1` | passe finale | 18:51:56 | 43 s | 0 | 5 | 5 | 0 | 0 | 0 |
| `revueFinaleV1` | passe finale | 18:52:46 | 50 s | 0 | 8 | 8 | 0 | 0 | 0 |
| `mfaLogin` | passe finale | 18:53:45 | 59 s | 0 | 6 | 6 | 0 | 0 | 0 |
| `verifyEmail` | passe finale | 18:54:36 | 51 s | 0 | 10 | 10 | 0 | 0 | 0 |
| `otpVerification` | passe finale | 18:55:22 | 46 s | 0 | 10 | 10 | 0 | 0 | 0 |
| `adminUsers` | passe finale | 18:56:13 | 50 s | 0 | 14 | 14 | 0 | 0 | 0 |
| `adminSecurity` | passe finale | 18:57:02 | 49 s | 0 | 5 | 5 | 0 | 0 | 0 |
| `stabilisationV1` | passe finale | 18:57:36 | 34 s | 0 | 6 | 6 | 0 | 0 | 0 |
| `idempotenceV1` | passe finale | 18:58:26 | 50 s | 0 | 11 | 11 | 0 | 0 | 0 |
| `revueContradictoireV1` | passe finale | 18:59:13 | 46 s | 0 | 25 | 18 | 0 | 4 | 3 |
| `analyseComplementaireV1` | passe finale | 18:59:54 | 41 s | 0 | 15 | 15 | 0 | 0 | 0 |
| `piecesJointesV1` | passe finale | 19:00:25 | 31 s | 0 | 4 | 4 | 0 | 0 | 0 |
| `ecranDiscussionV1` | passe finale | 19:01:06 | 41 s | 0 | 4 | 4 | 0 | 0 | 0 |
| `realtimeStabilisation` | passe finale | 19:01:54 | 48 s | 0 | 7 | 7 | 0 | 0 | 0 |
| `revocationSocketsV1` | passe finale | 19:02:59 | 65 s | 0 | 6 | 6 | 0 | 0 | 0 |
| `push` | passe finale | 19:03:34 | 35 s | 0 | 8 | 8 | 0 | 0 | 0 |
| `pushFcmNotifications` | passe finale | 19:04:21 | 47 s | 0 | 8 | 8 | 0 | 0 | 0 |
| `contratClientMobileV1` | passe finale | 19:05:06 | 45 s | 0 | 2 | 2 | 0 | 0 | 0 |
| `syncMobileV1` | passe finale | 19:06:04 | 58 s | 0 | 6 | 6 | 0 | 0 | 0 |
| `calls` | passe finale | 19:07:00 | 56 s | 0 | 14 | 14 | 0 | 0 | 0 |
| `curseurStableS2` | passe finale | 19:07:37 | 37 s | 0 | 2 | 2 | 0 | 0 | 0 |
| `curseurStableS2Dossier` | passe finale | 19:08:46 | 69 s | 0 | 9 | 9 | 0 | 0 | 0 |
| `curseurStableS2Complement` | passe finale | 19:09:23 | 37 s | 0 | 2 | 2 | 0 | 0 | 0 |

**Total e2e : 32 suites, 273 tests, 266 réussis, 0 échecs, 4 ignorés, 3 non écrits (`todo`).**

**Ignorés (4) et non écrits (3) :** ils sont dans `revueContradictoireV1` et n'ont pas changé.
- Ignorés : I4a, I4b, I4c et I7 portent sur l'ancien mécanisme d'idempotence, remplacé et couvert par `idempotenceV1`.
- Non écrits : W11 hors API, W12 hors API et ANOMALIE S2.

### Tests unitaires et statiques (code final, base réelle injoignable)

| Fichier | Tests | Réussis | Échecs | Ignorés |
|---|---|---|---|---|
| `errorNonDivulgationProductionV1` (nouveau) | 3 | 3 | 0 | 0 |
| `errorClassificationD6V1` | 34 | 34 | 0 | 0 |
| `errorHandlerVerrouV1` (+1 test de non-dérive) | 5 | 5 | 0 | 0 |
| `errorCodeContract` | 14 | 14 | 0 | 0 |
| `poolSaturationV1` | 4 | 4 | 0 | 0 |
| `authShortcut` | 16 | 16 | 0 | 0 |
| `adminGovernance` | 9 | 9 | 0 | 0 |
| `adminSecurity` | 11 | 11 | 0 | 0 |
| `adminUsers` | 23 | 23 | 0 | 0 |
| `auditLot2` | 10 | 10 | 0 | 0 |
| `auditLot3` | 7 | 7 | 0 | 0 |
| `messaging.integration` | 11 | 11 | 0 | 0 |
| `req-v1.integration` | 50 | 50 | 0 | 0 |
| `stabilisationV1` | 20 | 20 | 0 | 0 |
| `jobs.integration` | 14 | 12 | 0 | 2 |

`messaging.integration` est passé à 11/11 **après** la correction R-20 ; il était à 2/11 juste après le correctif R-12.

**Statiques :**

| Script | Code de sortie | Remarque |
|---|---|---|
| `check` | 0 | — |
| `check:perms` | 0 | — |
| `check:fields` | 0 | — |
| `check:mounts` | **1** | 10 implémentations sans contrat, 260 opérations sans implémentation (§I) |
| `check:models` | **1** | 7 écarts, identiques sur `HEAD` : préexistants, non traités |

Il n'existe ni lint ni vérification de types : le Backend est en JavaScript.

### Échecs observés pendant cette mission, et leur traitement

| Moment | Test | Cause | Traitement |
|---|---|---|---|
| Avant correction | R12-1, R12-2 | **Défaut R-12** (verrou TX-2 non borné) | Code corrigé (E.1) |
| Après E.1 | `messaging.integration` 2/11 | **Régression R-20** : le faux client Prisma n'a pas `$executeRawUnsafe` | Code corrigé (E.2) |
| Passe finale | `groupesD2D3D4V1` D2-b | **Faux positif de mon test** : `/SN/i` sur toute la réponse, qui contient des ULID aléatoires ; aucune fuite (rejetés : identifiants envoyés par le client) | Assertion rendue **précise**, sans l'affaiblir : valeurs exactes `"SN"`, nom de l'organisation supprimée, champs pays et suppression, motifs, champ de motif ; relance 13/13 deux fois |
| Lot précédent (rappel) | `curseurStableS2Dossier` S2-c3 | Course dans le test | Test corrigé (E.3) |
| Lot précédent (rappel) | S2-d | Rétention de la borne `xmin` (S2-X5) | Diagnostic ajouté ; non résolu au niveau du produit (S2 interdit) |

