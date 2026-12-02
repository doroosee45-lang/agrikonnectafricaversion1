# Preuves de tests : TX-1, TX-3 et décisions D1 à D6 (27/11/2026)

**Environnement commun :**
- Windows 11, Node 26.13.0, Prisma 5.22.0, PostgreSQL **18.4 embarqué** (un dossier de données neuf par suite, supprimé après) ;
- **faux GoTrue** (Supabase simulé, `tests/e2e/support/fake-gotrue.mjs`) ;
- serveur Express réel ;
- pour les tests multi-processus, une **seconde instance Backend** (processus Node séparé, son propre pool Prisma) sur la **même** base ;
- **pas de PgBouncer**, pas de Supabase réel ;
- base réelle et Supabase réel **rendus injoignables** : `DATABASE_URL` et `DIRECT_URL` vers `postgresql://isole:isole@127.0.0.1:1/isole`, `SUPABASE_URL` vers `http://127.0.0.1:1` ;
- SMS et e-mail en console, clés Twilio et Resend vides.

**Aucun résultat ci-dessous ne vaut validation de production.**

## 1. Commandes exactes

```text
# Une suite e2e (script scratchpad/e2e-isole.sh) :
DATABASE_URL=postgresql://isole:isole@127.0.0.1:1/isole DIRECT_URL=postgresql://isole:isole@127.0.0.1:1/isole \
SUPABASE_URL=http://127.0.0.1:1 SMS_PROVIDER=console EMAIL_PROVIDER=console TWILIO_ACCOUNT_SID= TWILIO_AUTH_TOKEN= RESEND_API_KEY= \
E2E_PG_DATA=<scratchpad>/pg-<pid>-<horodatage> node --test --test-concurrency=1 tests/e2e/<suite>.e2e.test.mjs
# Unitaires (aucune base joignable) :
node --test tests/<fichier>.test.mjs
# Statiques :
npm run check ; npm run check:perms ; npm run check:fields ; npm run check:mounts ; npm run check:models
```

## 2. Passe finale e2e sur le code FINAL

Du 2026-11-27 16:57:51 au 2026-11-27 17:21:44, 30 suites, une à la fois.

| Suite | Fin | Code de sortie | Tests | Réussis | Échecs | Ignorés | À faire |
|---|---|---|---|---|---|---|---|
| `recuperationRefreshD1D5V1` | 16:57:51 | 0 | 13 | 13 | 0 | 0 | 0 |
| `groupesD2D3D4V1` | 16:59:23 | 0 | 13 | 13 | 0 | 0 | 0 |
| `auditTransactionnelV1` | 17:00:17 | 0 | 1 | 1 | 0 | 0 | 0 |
| `revuePostCorrectionTx1Tx3V1` | 17:01:04 | 0 | 10 | 10 | 0 | 0 | 0 |
| `tx1tx3CorrectionsV1` | 17:02:13 | 0 | 16 | 16 | 0 | 0 | 0 |
| `arbitragesStabilisationV1` | 17:03:02 | 0 | 18 | 18 | 0 | 0 | 0 |
| `reconciliationComptesV1` | 17:03:42 | 0 | 4 | 4 | 0 | 0 | 0 |
| `transactionsV1` | 17:04:25 | 0 | 5 | 5 | 0 | 0 | 0 |
| `revueFinaleV1` | 17:05:01 | 0 | 8 | 8 | 0 | 0 | 0 |
| `mfaLogin` | 17:05:44 | 0 | 6 | 6 | 0 | 0 | 0 |
| `verifyEmail` | 17:06:25 | 0 | 10 | 10 | 0 | 0 | 0 |
| `otpVerification` | 17:07:10 | 0 | 10 | 10 | 0 | 0 | 0 |
| `adminUsers` | 17:07:58 | 0 | 14 | 14 | 0 | 0 | 0 |
| `adminSecurity` | 17:08:47 | 0 | 5 | 5 | 0 | 0 | 0 |
| `stabilisationV1` | 17:09:28 | 0 | 6 | 6 | 0 | 0 | 0 |
| `idempotenceV1` | 17:10:07 | 0 | 11 | 11 | 0 | 0 | 0 |
| `revueContradictoireV1` | 17:10:51 | 0 | 25 | 18 | 0 | 4 | 3 |
| `analyseComplementaireV1` | 17:11:34 | 0 | 15 | 15 | 0 | 0 | 0 |
| `piecesJointesV1` | 17:12:24 | 0 | 4 | 4 | 0 | 0 | 0 |
| `ecranDiscussionV1` | 17:13:09 | 0 | 4 | 4 | 0 | 0 | 0 |
| `realtimeStabilisation` | 17:13:57 | 0 | 7 | 7 | 0 | 0 | 0 |
| `revocationSocketsV1` | 17:14:39 | 0 | 6 | 6 | 0 | 0 | 0 |
| `push` | 17:15:17 | 0 | 8 | 8 | 0 | 0 | 0 |
| `pushFcmNotifications` | 17:15:57 | 0 | 8 | 8 | 0 | 0 | 0 |
| `contratClientMobileV1` | 17:16:43 | 0 | 2 | 2 | 0 | 0 | 0 |
| `syncMobileV1` | 17:17:28 | 0 | 6 | 6 | 0 | 0 | 0 |
| `calls` | 17:18:20 | 0 | 14 | 14 | 0 | 0 | 0 |
| `curseurStableS2` | 17:19:03 | 0 | 2 | 2 | 0 | 0 | 0 |
| `curseurStableS2Dossier` | 17:19:47 | 0 | 9 | 9 | 0 | 0 | 0 |
| `curseurStableS2Complement` | 17:20:52 | 0 | 2 | 2 | 0 | 0 | 0 |

**Total : 30 suites, 262 tests, 255 réussis, 0 échecs, 4 ignorés, 3 non écrits (`todo`).**

**Ignorés (4)**, tous dans `revueContradictoireV1` : I4a, I4b, I4c et I7. Ils portent sur l'ancien mécanisme d'idempotence, remplacé et couvert par `idempotenceV1`.

**Non écrits (3)**, dans `revueContradictoireV1` :
- W11 hors API (révocation de rôle faite directement en base, filet de 60 s) ;
- W12 hors API (suspension faite directement en base, même filet) ;
- ANOMALIE S2 (curseur temporel).

## 3. Tests unitaires et statiques (code final)

| Fichier | Code de sortie | Tests | Réussis | Échecs | Ignorés |
|---|---|---|---|---|---|
| `errorClassificationD6V1` (nouveau) | 0 | 34 | 34 | 0 | 0 |
| `errorHandlerVerrouV1` | 0 | 4 | 4 | 0 | 0 |
| `errorCodeContract` | 0 | 14 | 14 | 0 | 0 |
| `poolSaturationV1` | 0 | 4 | 4 | 0 | 0 |
| `authShortcut` | 0 | 16 | 16 | 0 | 0 |
| `adminGovernance` | 0 | 9 | 9 | 0 | 0 |
| `adminSecurity` | 0 | 11 | 11 | 0 | 0 |
| `adminUsers` | 0 | 23 | 23 | 0 | 0 |
| `auditLot2` | 0 | 10 | 10 | 0 | 0 |
| `auditLot3` | 0 | 7 | 7 | 0 | 0 |
| `messaging.integration` | 0 | 11 | 11 | 0 | 0 |
| `req-v1.integration` | 0 | 50 | 50 | 0 | 0 |
| `stabilisationV1` | 0 | 20 | 20 | 0 | 0 |
| `jobs.integration` | 0 | 14 | 12 | 0 | 2 |

**Statiques :**

| Script | Résultat |
|---|---|
| `check` | 0 |
| `check:perms` | 0 |
| `check:fields` | 0 |
| `check:mounts` | **1** (préexistant : 260 opérations du contrat sans implémentation ; 10 implémentations sans contrat, **dont les 3 routes D1**) |
| `check:models` | **1** (7 écarts, **identiques sur `HEAD`**, donc préexistants) |

Il n'existe ni script de lint ni vérification de types : le Backend est en JavaScript.

## 4. Contre-preuves (avant correction, mêmes tests)

| Test | Avant | Après |
|---|---|---|
| TX3-M1 : 6 ajouts de membres simultanés, sur A et B | 6 × 200, **4 ajouts perdus** | 6 sur 6 présents |
| D2-b et D3-c | Aucun champ `partial`, `rejectedParticipantOrgIds` ni `reused` ; 20 × 201 | Rejets listés ; 1 × 201 et 19 × 200 |
| D5-3 : compte supprimé | Connexion **200** avec jetons : établi par **lecture du code** seulement (`deleteMe` remplace l'e-mail, la récupération rend la main sur un profil DELETED). **Aucune contre-preuve exécutée avant la correction.** | 403, aucun jeton (TESTÉ) |
| AUD-1 (hypothèse) | — | 500, rien enregistré, **dès avant toute modification** : hypothèse réfutée |
| `adminUsers` AC-M2 (régression introduite puis corrigée pendant ce mandat) | Avec révocation `global` pour un compte suspendu : 401 au lieu de 403 | Portée `local` : 403 |

## 5. Échecs observés en cours de mandat, et leur traitement

| Passe | Test | Cause | Traitement |
|---|---|---|---|
| Non-régression 1 | 9 tests de groupes (`arbitrages`, `transactionsV1`, `revueFinaleV1`, `tx1tx3`, `revuePostCorrection`) | Contrat D3 (200 pour une réutilisation) | Assertions adaptées **et renforcées** (§8 du rapport principal) |
| Non-régression 1 | `adminUsers` AC-M2, et U-M2-4 en cascade | Effet de bord : révocation `global` sur un compte suspendu | Code corrigé (`porteeRevocation`) |
| Non-régression 1 | `curseurStableS2Dossier` S2-d (200 lignes non reçues) | Machine chargée ; borne `xmin` retenue ; test sans attente de la borne | Aucun code S2 ; 3 relances 3/3, puis passe finale 9/9 |
| Relance | `curseurStableS2Dossier` S2-c3 | Course dans le **test** (`fin` non affecté) | Documentée ; passe finale 9/9 |
| Premier passage D1/D5 | D1-5 | Le faux GoTrue confirme l'adresse à la connexion | Option du banc désactivée pour ce cas |
| Premier passage groupes | D4 | Mon test lisait `data.id` au lieu de `data.farm.id` | Test corrigé, assertions inconditionnelles |

## 6. Extraits de diagnostics (passe finale)

**recuperationRefreshD1D5V1**

```text
D1-1 : sans MFA 403 ; ADMIN 403 ; code invalide 401 ; sans preuve de session 403 ; traces {"auth.recovery.requested":1}
D1-2 : 1re 200 EN_ATTENTE_SECONDE_APPROBATION → statut RECOVERY_PENDING, connexion 403 ; même administrateur 409 ; 2e distincte 200 RESOLU → statut ACTIVE, rôles [["BUYER"]], organisations 1 ; connexion 200 ; approbateurs 2
D1-5 : canal non confirmé 403 « Preuve d’identité insuffisante : le canal cité n’est pas confirmé pour ce compte » ; sans demande 403 « Preuve d’identité insuffisante : aucune demande de l’utilisateur dans ce cycle »
D1-6 : {"COOPERATIVE_ADMIN sans nom":422,"BUYER avec nom de coopérative":422,"type privilégié":422,"organisation existante":422,"sans référence de preuve":422}
D1-8 : 2e approbation avec audit en échec 422 ; statut RECOVERY_PENDING, organisations 0, traces {"auth.recovery.approved":1,"auth.recovery.requested":1} ; reprise 200 RESOLU
D1-9 : ["409:CONFLICT","200:RESOLU"] ; organisations 1 ; traces {"auth.recovery.approved":2,"auth.recovery.requested":1,"auth.recovery.resolved":1}
D1-10 : refus 200 ; approbation sans nouvelle demande 403 ; reprise 200/200 RESOLU ; dossier 200 statut ACTIVE
D5-1 : actif 200 ; puis suspendu 401 (jetons renvoyés=false)
D5-2 : {"sansProfil":"401 « Session expirée, reconnecte-toi »","pending":"401 « Session expirée, reconnecte-toi »","supprime":"401 « Session expirée, reconnecte-toi »","invalide":"401 « Session expirée, reconnecte-toi »"}
D5-3 : compte supprimé → 403 (jetons=false) ; suspendu, mauvais mot de passe → 401 « Identifiants incorrects » ; bon mot de passe → 403
```

**groupesD2D3D4V1**

```text
D2-b : 201 « Groupe créé : certains participants n’ont pas été retenus » ; partiel=true ; rejetés ["org-inconnue-000000000","org-sup-1795795196069","01M8EVR3V6PSYDZ0JFKMGJ97T5"] ; membres enregistrés 3
D3-c : statuts [200,200,200,200,200,201,200,200,200,200,200,200,200,200,200,200,200,200,200,200] ; créés 1 ; réutilisés 19 ; groupes 1
D4 : création sans relation 201 ; sans droit 403 ; ferme de dan 201 ; lecture par un membre du groupe 404 ; visible dans sa liste=false
TX3-M1 : statuts [200,200,200,200,200,200] ; membres finaux 8 (attendu 8) ; ajouts perdus 0
TX3-M2 : statuts [200,200,200,200] ; final 4 ; attendu 4
TX3-M3 : ajout 200 ; créations ["200:true:2","200:true:2"] ; membres du groupe initial 3
TX3-M5 : requête en vol coupé ; attentes de verrou après coupure 0 ; groupes avant reprise 0 ; reprise 201
```

**auditTransactionnelV1**

```text
AUD-1 : injection=true ; réponse 500 (exploitation annoncée aucune) ; en base=false ; exploitations portant ce nom 0
```

**revuePostCorrectionTx1Tx3V1**

```text
TX1-RC1a : refus 403 ; ancien jeton d’accès → API 401, Supabase getUser refusé ; ancien jeton de rafraîchissement → 401
TX1-RC1b : {"GET /me":"403 recoveryPending","POST /auth/mfa/setup":"403 recoveryPending","POST /me/push-devices":"403 recoveryPending","GET /notifications":"403 recoveryPending","GET /messaging/conversations":"403 recoveryPending"} ; Socket.IO refusé (44{"message":"UNAUTHORIZED"}) ; /auth/refresh 401 puis /me -
TX1-RC3a : connexion de B 409 CONFLICT « Ce compte doit être rapproché par le support : son adresse ou son téléphone est déjà utili » ; profil A modifié=false ; profil B créé=false ; traces B {"auth.profile.recovery_conflict":1}
TX1-RC4 : connexion avec audit en échec 422 VALIDATION_ERROR ; profil=false ; organisations 0 ; reprise 200 ; traces {"auth.profile.recovered":1}
TX3-RC1 : {"base":"201:même","casse":"201:autre","espaces":"201:autre","bords":"200:même","description":"200:même"}
TX3-RC2 : demandés 4 (1 valide, 1 inconnu, 1 supprimé, 1 autre pays) → 201, participants enregistrés 2 (administrateur + 1) ; réponse porte les rejetés=["rejectedParticipantOrgIds"] ; tous invalides → 403
DB-RC2a : B pendant le verrou de A → ["503:DB_LOCK_TIMEOUT","503:DB_LOCK_TIMEOUT","503:DB_LOCK_TIMEOUT","503:DB_LOCK_TIMEOUT","503:DB_LOCK_TIMEOUT","503:DB_LOCK_TIMEOUT"] en 3066 ms, Retry-After 1 ; attentes de verrou pendant=0 après=0 ; GET /me sur B pendant la contention 200 ; reprise B 201, A 200 (même groupe=true) ; groupes 1
DB-RC2b : statuts {"200":19,"201":1} ; groupes 1
DB-RC2c : statuts [200,200,200,200,200,200,200,200,200,200] ; organisations 1 ; traces {"auth.profile.recovered":1}
DB-RC1 : classe PrismaClientKnownRequestError ; code P2010 ; meta {"code":"55P03","message":"ERROR: canceling statement due to lock timeout"}
```

**revocationSocketsV1**

```text
RV-1 : logout 200 ; appareil 1 coupé en 0 ms (motif LOGOUT) ; appareil 2 connecté=true, envoi true
RV-5 : instance 1 (traite la requête) coupée en 24 ms ; instance 2 (autre processus) coupée en 460 ms — filet 700 ms
```

## 7. Tests non exécutés, et pourquoi

| Test | Motif |
|---|---|
| Tout test sur **Supabase réel**, GoTrue réel, RLS, PostgREST, Storage | D7 bloqué : aucun accès en lecture seule |
| PgBouncer, plusieurs machines, charge | Pas d'environnement |
| Web et Mobile (affichage de D2 et D3) | Hors périmètre du mandat |
| Android | Non concerné |
| Suites V2 à V5 (`journeys`, `adminOperations`…) | Hors V1 ; échecs connus et préexistants (modules retirés) |
