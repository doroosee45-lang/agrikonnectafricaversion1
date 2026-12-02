# Rapport complémentaire de stabilisation V1 (27/11/2026)

**Périmètre : V1 uniquement.** Aucun module V2 n'est monté, restauré ou anticipé. Aucune requête n'a été exécutée sur Supabase. Aucune migration n'a été créée ni appliquée. Rien n'est committé ni poussé.

**Niveaux de preuve utilisés :**
- **ANALYSÉ** : lecture du code ou des documents, sans exécution.
- **TESTÉ** : exécuté sur le banc (PostgreSQL 18.4 embarqué, faux GoTrue, Socket.IO réel), avec la base réelle rendue injoignable (`DATABASE_URL` et `SUPABASE_URL` vers `127.0.0.1:1`).
- **VALIDÉ** : environnement réel, sans limite majeure. **Aucun point de ce rapport n'est VALIDÉ.**

Ce rapport complète :
- [backend/docs/REVUE_FINALE_V1.md](../backend/docs/REVUE_FINALE_V1.md) ;
- [backend/docs/DOSSIER_S2_CURSEUR_STABLE.md](../backend/docs/DOSSIER_S2_CURSEUR_STABLE.md) ;
- la partie 3 de [AUDIT_PARITE_ROLES_ESPACES_WEB_MOBILE_V1.md](AUDIT_PARITE_ROLES_ESPACES_WEB_MOBILE_V1.md) (Web, Mobile, Core API).

---

## 1. État initial exact

| Élément | Constat |
|---|---|
| Branche demandée | `correction/backend-v1` (dernier commit `2f58624`) |
| Branche du répertoire de travail | `feature/push-fcm`, `HEAD` = `0676118` |
| Relation | `correction/backend-v1` est **ancêtre** de `HEAD`. `feature/push-fcm` = `correction/backend-v1` + 22 commits (push FCM, messagerie, appels, parité Mobile). Aucun commit de `correction/backend-v1` ne manque à `HEAD`. |
| Choix | **Pas de changement de branche.** Il aurait exposé 87 modifications non committées, dont celles de l'autre contributeur. Tout le travail Backend de `correction/backend-v1` est présent. **Le report vers `correction/backend-v1` est une décision qui vous revient.** |
| Modifications non committées au départ | 87 entrées : mon travail Web et Mobile de la mission précédente, plus 7 fichiers de l'autre contributeur |
| Backend au départ | Seul `backend/docs/REQUIREMENTS.md` modifié (régénéré, mission précédente) |
| Remisages (stash) | Aucun |

## 2. Anomalies V1 constatées (cette mission)

| Code | Anomalie | Fichier | Niveau |
|---|---|---|---|
| **TX1-b** | Un compte orphelin récupéré reçoit **toujours FARMER**, quel que soit le type demandé à l'inscription (BUYER, COOPERATIVE_ADMIN…) | [auth.service.js](../backend/src/modules/auth/auth.service.js), `creerProfilDepuisAuth` (retiré) | TESTÉ (contre-preuve sur `HEAD`) |
| **TX1-c** (nouveau) | 10 connexions simultanées d'un orphelin : **8 réponses 409** sur `HEAD` | idem, récupération dans `login` | TESTÉ |
| **TX1-d** (nouveau) | Même chemin par `/auth/sync-profile` : FARMER attribué à tout compte créé directement côté Supabase | idem, `syncProfile` | TESTÉ |
| **TX1-e** (nouveau) | Un profil recréé ne reprend pas la confirmation d'adresse portée par Supabase | idem | ANALYSÉ, corrigé |
| **TX3-a** | Le verrou de création de groupe sérialise **tous les locataires** sur un même nom (`GROUP:GRP:<nom>`) | [messaging.service.js](../backend/src/modules/messaging/messaging.service.js), `createGroup` | TESTÉ : sur `HEAD`, un autre locataire attend le verrou |
| **TX3-b** | La revue la disait « par nombre de membres ». En réalité, le filtre `hasEvery` combiné à l'égalité des tailles compare déjà des ensembles. **Seule faille :** un tableau stocké avec un doublon (donnée antérieure) n'était pas reconnu, et un doublon de groupe était créé. | idem | TESTÉ : TX3-4 passe sur `HEAD`, TX3-6 y échoue |
| **JOBS-1b** | Une tâche qui dépasse le délai de sa transaction **perd le verrou PostgreSQL** pendant qu'elle continue : une autre instance peut la relancer | [jobs/index.js](../backend/src/jobs/index.js), `runJob` | **TESTÉ** (était ANALYSÉ) : verrou libre à 500, 1000 et 1500 ms, tâche toujours en cours |
| **S2-h** (nouveau) | Le curseur de `deltaSync` mêle l'horloge du serveur Node (`Date.now()`) et l'horodatage de la base : un écart d'horloge peut, à lui seul, faire perdre des messages | `deltaSync` | ANALYSÉ, non corrigé (S2 interdit) |

**Diagnostic de ma part, réfuté par la mesure :** j'ai d'abord supposé un chevauchement **dans un même processus**, quand la transaction d'une tâche expire. JOBS-1d a montré le contraire : `prisma.$transaction` ne rend la main qu'à la fin réelle du rappel, donc la garde `running` tient. J'ai retiré la correction que j'avais écrite : `jobs/index.js` est identique à `HEAD`.

## 3. Cause technique

| Code | Cause |
|---|---|
| TX1-b, TX1-d | Le rôle d'origine n'était écrit nulle part où le serveur pouvait le relire. Seul `user_metadata` existait, et il est modifiable par l'utilisateur : la règle « ne jamais lire le rôle dans les métadonnées » imposait donc un rôle fixe. |
| TX1-c | Pas de verrou ni de revérification : deux connexions créaient le même profil, la seconde échouait sur la clé primaire, qui était traduite en 409. |
| TX3-a | Clé du verrou construite sur le seul nom du groupe. |
| TX3-b | Comparaison des longueurs de tableaux au lieu des ensembles normalisés. |
| JOBS-1b | Verrou transactionnel (correction JOBS-1). PostgreSQL l'annule à l'expiration du délai, mais la promesse JavaScript de la tâche continue. |

## 4. Corrections réalisées (locales, testées, non committées)

### TX-3 : groupes, selon l'arbitrage approuvé

- **Clé du verrou :** `conversation:GROUP:<organisation administratrice>:GRP:<nom>` (`cleVerrouGroupe`). Deux groupes identiques ont forcément le même administrateur, donc l'exclusion est conservée, et deux locataires ne s'attendent plus.
- **Isolation** entre organisations administratrices : inchangée.
- **Identifiants normalisés** (`String`, `trim`, sans doublon). L'administrateur reste en tête.
- **Comparaison déterministe :**
  - ensembles triés comparés élément par élément ;
  - candidats triés par `(createdAt, id)`, donc le premier groupe créé gagne toujours.
- **Attributs d'identité documentés dans le code :**
  - type `GROUP` et statut `OPEN` ;
  - nom sans les espaces de bord, sensible à la casse et aux espaces internes ;
  - administrateur ;
  - ensemble des membres.
  - La description n'en fait pas partie.
- **Aucune contrainte d'unicité ajoutée**, aucune migration. Les données existantes restent lisibles : `subjectId` est inchangé.

### TX-1 : comptes orphelins, selon l'arbitrage approuvé

- **Plus aucune attribution arbitraire de FARMER.** `creerProfilDepuisAuth` est remplacée par `recupererCompteOrphelin`.
- **Rôle d'origine conservé.** À l'inscription, le type de compte est écrit dans `app_metadata.agrikonnect_registration`, par la clé de service. L'utilisateur ne peut pas le modifier.
- **Récupération du rôle, en deux sources :**
  1. `app_metadata` ;
  2. à défaut, l'audit `auth.register.compensation_failed`, qui porte désormais le type demandé.
  - Seuls les 7 types en libre-service sont acceptés : un `SUPER_ADMIN` injecté est ignoré.
- **Même règle qu'à l'inscription.** Organisation, adhésion et coopérative passent par une fonction unique, `creerEspaceDuCompte`, partagée avec `register`.
- **État de récupération contrôlé** quand le rôle est indéterminable :
  - profil seul, statut `RECOVERY_PENDING` (colonne texte existante, **aucune migration**) ;
  - aucune organisation, aucun rôle ;
  - connexion refusée en **403 `recoveryPending`**, **seulement après** vérification du mot de passe : un mauvais mot de passe reçoit 401, sans indice sur l'état du compte ;
  - le middleware et `sync-profile` appliquent la même règle.
- **Traçabilité :** audit `auth.profile.recovered` (type, source, organisation) ou `auth.profile.recovery_pending`, écrit **dans la même transaction** que la réparation (tout ou rien).
- **Idempotence et concurrence :**
  - verrou transactionnel par compte, puis revérification ;
  - une répétition ne crée rien et n'audite rien.
- **Réconciliation** (lecture seule) : ajout de `typeOrigine` aux orphelins et de la liste `recuperationsEnAttente`.

### JOBS-1 / POOL-1

- **Aucun changement de code.**
  - La libération transactionnelle du verrou et le 503 `DB_POOL_EXHAUSTED` avec `Retry-After: 2` sont conservés et retestés.
  - Le chevauchement entre instances après expiration est **mesuré**.
  - Les tâches V1 qui écrivent (`notifications.purge`, `idempotency.purge`) sont **prouvées idempotentes** quand elles se chevauchent ou sont rejouées (JOBS-1e).
- **Nouvels essais côté clients (ANALYSÉ) :**
  - requêtes : 1 nouvel essai sur erreur serveur, 2 sur erreur réseau, aucun sur 4xx ;
  - mutations : aucun ;
  - file hors ligne Mobile : attente exponentielle de 5 s à 10 min, **sans plafond du nombre d'essais**, sans boucle serrée ; `Retry-After` n'est pas lu, mais l'attente minimale (5 s) le dépasse.

### S2 : étude uniquement

- Le §14 ajouté au dossier S2 couvre :
  - l'isolation de la pagination actuelle ;
  - la base de temps mixte ;
  - les exigences V1 de modification et de suppression des messages (**aucune dans le CdC V1**) ;
  - 11 scénarios d'intégration préparés ;
  - un plan de migration et de retour arrière, documentaire.
- **Aucun code, aucune migration, aucune activation.**

### Lectures Supabase : préparées, non exécutées

- Le dossier [LECTURES_SUPABASE_A_AUTORISER_V1.md](../backend/docs/LECTURES_SUPABASE_A_AUTORISER_V1.md) contient :
  - L1 : version PostgreSQL ;
  - L2 : taille et nombre de lignes de `messages` ;
  - L3 : inventaire des orphelins ;
  - L4 : comparaison **exhaustive** des objets M1 (7 types, 57 colonnes, 11 index, 7 clés étrangères, RLS, privilèges), avec le tableau des valeurs attendues et une règle de décision.
- Chaque bloc tourne dans `BEGIN TRANSACTION READ ONLY … ROLLBACK`.

## 5. Tests exécutés et résultats exacts

Voir le §5 bis en fin de document, complété après l'exécution.

## 6. Risques techniques résiduels

| Risque | Niveau | Remarque |
|---|---|---|
| `app_metadata` à la création n'a été testé qu'avec le faux GoTrue | ANALYSÉ pour Supabase | L'API d'administration de Supabase l'accepte, mais ce n'est pas vérifié sur l'environnement réel. |
| **Orphelins antérieurs au correctif** : sans `app_metadata` ni type dans l'audit, ils passeront en `RECOVERY_PENDING` à leur prochaine connexion. Avant, ils recevaient FARMER automatiquement. | ANALYSÉ | Leur nombre est inconnu (lecture L3). Changement de comportement voulu par l'arbitrage. |
| Aucun circuit de résolution des comptes `RECOVERY_PENDING` | ANALYSÉ | Les écrans d'administration Web et Mobile ne connaissent que `ACTIVE` et `SUSPENDED` : le bouton ne propose que « suspendre ». Le statut s'affiche brut dans la pastille Mobile. |
| **Déploiement progressif de TX-3** : une ancienne et une nouvelle instance n'utilisent pas la même clé de verrou | ANALYSÉ | Pendant la bascule, deux créations simultanées identiques pourraient produire deux groupes. Déployer toutes les instances ensemble, ou accepter ce risque bref. |
| Ajout ou retrait de membre concurrent d'un `createGroup` identique | ANALYSÉ | `addGroupMember` et `removeGroupMember` ne prennent pas le verrou. Le résultat dépend de l'ordre, sans corruption. Préexistant. |
| JOBS-1b entre instances | **TESTÉ** | Borné par l'idempotence des tâches V1 (JOBS-1e). Les tâches V1 sont des instructions uniques, loin des 30 min. |
| PgBouncer, pool `connection_limit=5`, volumes réels | Non mesuré | Il faut l'environnement réel. |
| S2 (perte possible de messages en synchronisation) et S2-h (écart d'horloge) | TESTÉ / ANALYSÉ | Implémentation interdite à ce stade. |
| W-exp, W-sb, W-multi (sockets) | Voir la revue finale | Inchangés. |

## 7. Décisions métier en attente

1. **Comptes `RECOVERY_PENDING` :**
   - qui confirme le type de compte, et avec quelle preuve ;
   - par quel écran : aucun n'existe aujourd'hui, et le construire relève d'une décision.
2. **`/auth/sync-profile`** : un compte créé directement côté Supabase (sans passer par l'inscription) est désormais placé en récupération contrôlée au lieu de recevoir FARMER. À confirmer. Ni le Web ni le Mobile n'appellent cette route aujourd'hui.
3. **Identité d'un groupe** :
   - casse et espaces internes du nom ;
   - contrainte d'unicité en base, non ajoutée.
4. **Planificateur** : une seule instance (`JOBS_ENABLED=false` sur les autres), ou acceptation du chevauchement idempotent.
5. **S2** :
   - confirmer qu'aucune modification ni suppression de message n'est attendue en V1 ;
   - confirmer que l'accusé de lecture hors ligne n'est pas exigé ;
   - puis choisir l'option A et le contrat additif.
6. **Points de la mission précédente** (voir la partie 3 de l'audit de parité) :
   - consentement SMS, que j'ai tranché hors V1 et que vous pouvez renverser ;
   - page Admin « Conformité » ;
   - accroches publiques « Projets » ;
   - `/public/map` ;
   - NFR-04 et NFR-07 ;
   - régénération du contrat OpenAPI ;
   - routes V3 encore montées.
7. **M1** : application, ou déclaration comme déjà appliquée, après la lecture L4.
8. **Branche** : report des modifications sur `correction/backend-v1`, ou poursuite sur `feature/push-fcm`.

## 8. Éléments qui nécessitent Supabase réel (après autorisation)

- Lectures L1 à L4 du dossier dédié.
- Comportement réel de `app_metadata` (création, lecture à la connexion, absence de modification par l'utilisateur).
- PgBouncer : verrous transactionnels de TX-1, TX-3 et JOBS-1, et forme de lecture S2.
- Volumes, pool, latence ; délai réel de révocation des sockets.

## 9. Éléments qui nécessitent un appareil Android réel

Voir la partie 3 de l'audit de parité. Rien n'a été exécuté sur appareil : le débogage USB n'est pas activé.

- Parcours des 25 rôles.
- File hors ligne en mode avion, puis reprise.
- Notifications push.
- Appels.
- Écran de refus `recoveryPending` : le Mobile affiche le message du serveur. Le rendu est ANALYSÉ, non vu.
- Une nouvelle APK est nécessaire : celle en service ne contient pas les corrections.

## 10. État de l'intégration Backend ↔ Web ↔ Mobile

- **Core API réel local** : sonde sans jeton (mission précédente, voir la partie 3 de l'audit), à partir des chemins des clients Web et Mobile.
  - Aucun écran V1 accessible n'appelle une route absente, sauf A1 et A2, à arbitrer.
  - Toutes les routes privées répondent 401 sans jeton.
- **Parcours authentifiés réels : non exécutés.** Aucun compte de test n'a été fourni.
- **Contrat d'erreur `recoveryPending`** : 403 avec `details.recoveryPending`, même forme que `emailNotConfirmed`.
  - Aucun client ne lit ce drapeau, mais les deux affichent le message du serveur tel quel : Mobile [States.tsx:80](../apps/Mobile/src/components/ui/States.tsx#L80), Web [Login.tsx:47](../apps/web/src/pages/auth/Login.tsx#L47). ANALYSÉ, non vu à l'écran.
  - Aucune modification Web ou Mobile n'a été faite dans cette mission.

## 11. Conformité avec le CdC V1

- **V1-F02 (authentification et profils, CdC V1 §3.2)** : l'inscription et la connexion ne déforment plus le type de compte d'un compte récupéré. La règle de création est unique.
- **V1-F13 (qualité)** :
  - nouveaux tests de concurrence (≥ 10 requêtes simultanées) et d'injection de panne, comme l'exige le rapport sur les transactions ;
  - contre-preuves exécutées sur `HEAD`.
- **Messagerie (§3.1)** : aucune fonctionnalité ajoutée. La modification et la suppression de messages ne sont pas exigées.
- **Aucun élargissement de périmètre :**
  - pas de nouvelle route, pas de nouvelle table, pas de migration, pas d'écran ;
  - le statut `RECOVERY_PENDING` est une valeur de la colonne texte existante `profiles.status`.

## 12. Fichiers modifiés

Voir le §12 bis en fin de document (liste générée depuis `git status`).

## 13. Modifications locales, testées, validées et non committées

| Modification | Locale | Testée | Validée | Committée |
|---|---|---|---|---|
| TX-3 (`messaging.service.js`) | oui | oui (banc) | non | non |
| TX-1 (`auth.service.js`, `middleware/auth.js`, `reconcilier-comptes.mjs`) | oui | oui (banc, faux GoTrue) | non | non |
| Faux GoTrue : `app_metadata` (banc de test) | oui | oui | sans objet | non |
| RC-2 : l'attendu passe de FARMER à BUYER (justifié par l'arbitrage TX-1) | oui | oui | sans objet | non |
| JOBS-1 : aucun changement de code (correction retirée) | sans objet | oui | non | sans objet |
| Dossier S2 §14, lectures Supabase, ce rapport | oui | syntaxe SQL vérifiée sur le banc (voir §5 bis) | non | non |
| Web et Mobile (mission précédente) | oui | oui (voir la partie 3) | non | non |

## 14. Prochain lot de corrections, par priorité

| Priorité | Lot | Condition |
|---|---|---|
| **P0** | Lectures L1 à L4 sur Supabase, puis décision M1 | Votre autorisation |
| **P0** | Circuit de résolution des comptes `RECOVERY_PENDING`, ou procédure manuelle documentée | Décision métier (§7.1) |
| **P1** | Validation de `app_metadata` sur un environnement Supabase de préproduction | Autorisation, environnement |
| **P1** | Rétablir les deux tests V1 qui ne se chargent plus : `families-v1.integration` et `auditLot1` | Correction de leurs imports de modules retirés, sans affaiblir les assertions |
| **P1** | Rétablir un test e2e du parcours V1 de vérification en administration : `adminOperations` dépend de `/listings` | Réécriture du montage du test |
| **P1** | Banc e2e : dossier PostgreSQL partagé entre suites (73 échecs en cascade) | Correction du banc |
| **P1** | Validation Android des 25 rôles, du hors ligne et du push | Débogage USB, comptes de test, nouvelle APK |
| **P2** | Libellés du statut `RECOVERY_PENDING` dans les écrans d'administration Web et Mobile | Après la décision §7.1 |
| **P2** | S2 : implémentation | Décision d'architecture et levée de l'interdiction |
| **P2** | Planificateur sur une instance unique | Décision §7.4 |
| **P3** | Contrat OpenAPI, arbitrages A1 et A2, `/public/map`, NFR-04 et NFR-07 | Vos arbitrages |

## 15. Fonctionnalités V2 et suivantes laissées intactes, hors périmètre

- **Modules Backend non montés, non restaurés :**
  - `/sms`, `/alerts`, `/lots`, `/projects`, `/insights` ;
  - `/orders`, `/transport`, `/listings`, `/certifications`, `/seasons` ;
  - `/sync`, `/precision`, `/iot`, `/satellite`, `/agronomic-ranges`.
- **Routes V2 et V3 encore montées, non modifiées (à arbitrer) :**
  - offres groupées (V2) ;
  - `/plots/:id/suitability`, `rotation-plans`, `farming-plans`, `yield-estimates` (V3).
- **Tâches planifiées hors V1, non modifiées :**
  - `listings.expire`, `orders.expirePending`, `disputes.sla` (V2) ;
  - `dataroom.expireAccess` (V4), `apikeys.expire` (V5) ;
  - versions inertes (V3) : `iot.markSilent`, `recommendations.monitor`, `satellite.acquire`, `sensors.detectAnomalies`, `alerts.escalate`.
- **Messagerie :** `contactAboutListing` (annonce V2), conservé sans modification.
- **Écrans hors V1 conservés mais non routés ou non liés :**
  - Web : `SmsConsent`, `AgricultureCountry` ;
  - Mobile : 18 écrans listés dans `tests/perimetre-v1.test.mts`.
- **Page Admin « Conformité »** (certifications, V3) : toujours dans le menu SuperAdmin, non modifiée (A1).
- **Schéma de données :** aucune table V2 et suivantes modifiée, aucune migration.
- **Migration M1 Academia :** préparée, non appliquée.

---

## 5 bis. Tests exécutés : résultats exacts (27/11, banc isolé)

**Nouveau fichier :** `backend/tests/e2e/arbitragesStabilisationV1.e2e.test.mjs`.

| Exécution | Résultat |
|---|---|
| Avec les corrections | **14/14** |
| Contre-preuve : même fichier sur le code de `HEAD` (copie hors arbre, banc corrigé) | **4 réussis, 10 en échec** |

**Échecs sur `HEAD` :**
- TX3-3 : un autre locataire attend le verrou ;
- TX3-6 : doublon de groupe créé ;
- TX1-R1 à TX1-R8 :
  - FARMER attribué partout, y compris quand les métadonnées utilisateur portent `accountType: SUPER_ADMIN` ;
  - **8 réponses 409 sur 10** en connexions simultanées.

**Réussis sur `HEAD` :**
- TX3-4 : la déduplication par ensemble existait déjà ;
- TX3-5 ;
- JOBS-1d et JOBS-1e : constats, pas des corrections.

| Test | Mesure clé |
|---|---|
| TX3-3 | Autre locataire servi en 151 ms pendant le verrou ; même administrateur bloqué jusqu'à la libération |
| TX3-4 | 20 envois concurrents, même nom et même taille → 2 groupes, chacun avec ses membres |
| TX3-5 | 20 envois, ordres et doublons différents → 1 groupe, administrateur en tête |
| TX1-R1 / R2 / R3 | BUYER (COMPANY), COOPERATIVE_ADMIN (organisation et coopérative), SUPPLIER (source audit) |
| TX1-R4 / R5 | Mauvais mot de passe 401 ; 3 connexions 403 `recoveryPending` ; aucun rôle, aucune organisation, 1 seul audit ; `SUPER_ADMIN` injecté ignoré |
| TX1-R6 | 10 connexions simultanées → 10 × 200, 1 organisation, 1 audit |
| TX1-R7 | Panne pendant la récupération → ni profil ni audit ; reprise réussie |
| TX1-R8 | `sync-profile` : même règle, idempotent |
| JOBS-1d | Même processus : 2e exécution refusée. Verrou libre pour une autre connexion à 500, 1000 et 1500 ms pendant la tâche |
| JOBS-1e | 3 purges concurrentes : 30 notifications et 25 clés supprimées une seule fois ; 5/5 non lues conservées ; rejeu → 0 |

**Non-régression e2e** (chaque suite seule, dossier PostgreSQL neuf, base réelle injoignable) :

| Suite | Résultat |
|---|---|
| reconciliationComptesV1 (RC-2 mis à jour) | 4/4 |
| revueFinaleV1 | 8/8 |
| transactionsV1 | 5/5 |
| jobsVerrousV1 | 3/3 |
| stabilisationV1 | 6/6 |
| revueContradictoireV1 | 18 réussis, 4 ignorés, 3 `todo` (inchangé) |
| idempotenceV1 | 11/11 |
| mfaLogin | 6/6 |
| verifyEmail | 10/10 |
| otpVerification | 10/10 |
| ecranDiscussionV1 | 4/4 |
| realtimeStabilisation | 7/7 |
| adminUsers | 14/14 |

**Tests unitaires et d'intégration :**
- 0 échec : adminGovernance 9/9, adminMonitoring 8/8, adminSecurity 11/11, auditLot2 10/10, auditLot3 7/7, authShortcut 16/16, jobs.integration 12 réussis (2 ignorés), messaging.integration 11/11, req-v1.integration 50/50, stabilisationV1 20/20, poolSaturationV1 4/4.
- `hardware` 27/29 : les 2 échecs sont **antérieurs**. L'un importe `iot.service.js` (module V3 retiré), l'autre lit `jobs/index.js`, identique à `HEAD`.

**Vérifications statiques :** `check`, `check:perms` et `check:fields` OK.

**Lectures SQL :** exécutées sur le **banc** en transaction en lecture seule (pas Supabase). L1, L2 et L4 OK ; L3 en échec attendu (pas de schéma `auth`) ; une écriture est bien refusée.

**Non relancés dans cette mission :** Web et Mobile, aucun fichier client n'ayant été modifié. Les résultats de la mission précédente sont dans la partie 3 de l'audit : Mobile 322/322, Web 61/62.

## 12 bis. Fichiers modifiés (`git status`, tous non committés)

**Cette mission, Backend (9 entrées) :**
- ` M backend/docs/DOSSIER_S2_CURSEUR_STABLE.md`
- ` M backend/scripts/reconcilier-comptes.mjs`
- ` M backend/src/middleware/auth.js`
- ` M backend/src/modules/auth/auth.service.js`
- ` M backend/src/modules/messaging/messaging.service.js`
- ` M backend/tests/e2e/reconciliationComptesV1.e2e.test.mjs`
- ` M backend/tests/e2e/support/fake-gotrue.mjs`
- `?? backend/docs/LECTURES_SUPABASE_A_AUTORISER_V1.md`
- `?? backend/tests/e2e/arbitragesStabilisationV1.e2e.test.mjs`

**Cette mission, documentation :** `docs/RAPPORT_STABILISATION_V1_COMPLEMENTAIRE.md` (nouveau).

**Missions précédentes de cette session (Web, Mobile, `backend/docs/REQUIREMENTS.md`, rapports d'audit) :** voir la partie 3 de l'audit de parité.

**Autre contributeur, non touchés :** 7 fichiers, empreintes SHA-256 identiques au début de la mission. Il s'agit de `apps/web/package.json`, `package-lock.json`, `App.tsx`, `pages/public/Home.tsx`, `pages/public/MapPage.tsx`, `tr.md` et `app.json`.

**Total `git status` :** 97 entrées. `HEAD` = `0676118`, branche `feature/push-fcm`. Aucun commit, aucun push.
