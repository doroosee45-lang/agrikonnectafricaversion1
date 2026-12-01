# Matrice des décisions D1 à D7 : Backend V1 (27/11/2026)

**Environnement des tests :** PostgreSQL 18.4 embarqué isolé, **faux GoTrue**, serveur Express réel ; pour les tests multi-processus, une seconde instance Backend dans un processus Node séparé, sur la même base, **sans PgBouncer**.

**Aucune ligne n'est VALIDÉE AVEC PREUVES en environnement réel.** Les résultats chiffrés sont dans [PREUVES_TESTS_TX1_TX3_V1.md](PREUVES_TESTS_TX1_TX3_V1.md).

| Décision | Choix | Implémentation (fichiers) | Tests | Preuves clés | État |
|---|---|---|---|---|---|
| **D1** Récupération des comptes bloqués | **A** : procédure renforcée | `backend/src/modules/admin/recuperation.service.js` (nouveau) ; routes `GET /admin/recoveries/:id`, `POST …/approvals`, `POST …/refusal` (`admin.routes.js:132-162`) ; demande enregistrée à la connexion (`auth.service.js:480`, `enregistrerDemandeRecuperation`) ; registre `ACTIONS_RECUPERATION`, `cycleDeRecuperation`, `verrouillerCompte` (`auth.service.js:900-958`) | `recuperationRefreshD1D5V1` D1-1 à D1-10 | Sans MFA 403, ADMIN 403, code faux 401, sans preuve de session 403 ; une approbation → en attente ; même administrateur 409 ; deux distincts → RÉSOLU, BUYER, connexion 200 ; canal non confirmé ou absence de demande → 403 ; type incohérent ou organisation existante → 422 ; adhésion déjà présente ou historique non tracé → 409 ; audit en échec → **rien validé**, puis reprise ; 2 secondes approbations simultanées → **une seule** résolution ; refus → cycle clos, reprise avec nouvelle demande | **TESTÉ E2E** |
| | | Limites | | Registre dans `audit_logs` (pas de table dédiée : aucune migration) ; comptes « rejetés » et « en conflit » (sans profil) non couverts ; conflit e-mail ou téléphone non reproductible tant que les contraintes d'unicité de la base sont en place | **RISQUE ACCEPTÉ** (R-01), **BLOQUÉ** (R-03) |
| **D2** Participants invalides | **B** : création partielle | `messaging.service.js:357-376` (`demandes`, `rejectedParticipantOrgIds`), `:429` (réponse) ; aucun participant retenu → 403, aucun groupe | `groupesD2D3D4V1` D2-a à D2-d | Inconnu, supprimé, autre pays, doublons, espaces → `partial: true`, 3 rejetés listés **sans motif**, base = réponse ; aucun valide ou soi-même seul → 403, 0 groupe ; liste malformée → 422 | **TESTÉ E2E** ; affichage Web et Mobile **BLOQUÉ** (hors périmètre, R-05) |
| **D3** Réutilisation | **A** : 200 `reused: true`, 201 `reused: false` | `messaging.routes.js:66-77` ; `messaging.service.js:429` | `groupesD2D3D4V1` D3-a à D3-c ; `revuePostCorrectionTx1Tx3V1` TX3-RC1, DB-RC2b | Nouveau → 201 `false` ; identique (ordre, doublons, autre description) → 200 `true` ; casse, espaces internes, autre administrateur → nouveaux groupes ; **20 demandes sur 2 processus → 1 × 201, 19 × 200, 1 groupe** | **TESTÉ MULTI-PROCESSUS** |
| **D4** Relation préalable | **A** : aucune | Aucun changement : règle existante (`validateAllowedOrgs` : existe, non supprimée, même pays) | `groupesD2D3D4V1` D4 ; D2-b | Sans relation → 201 ; sans droit `messages.write` → 403 ; autre pays et supprimée → rejetées ; ferme privée d'un membre : lecture par un autre membre → **404**, absente de sa liste | **TESTÉ E2E** |
| **D5** Refresh et statut | **A** : contrôle strict | Règle unique `refusAccesProfil` (`middleware/auth.js:29`), utilisée par le middleware, la connexion (`auth.service.js:476`) et le refresh (`auth.service.js:531`) ; statut autorisé : **`ACTIVE`** seul (valeurs écrites par le code : ACTIVE, SUSPENDED, DELETED, RECOVERY_PENDING) ; plus de divulgation de statut avant le mot de passe (`:342`) | `recuperationRefreshD1D5V1` D5-1 à D5-3 | Actif → 200 ; suspendu entre deux refresh → **401**, aucun jeton ; profil absent, en récupération, supprimé, jeton invalide → 401 générique ; **compte supprimé : connexion 403 (avant : 200 avec jetons)** ; suspendu avec un mauvais mot de passe → 401 « Identifiants incorrects » | **TESTÉ E2E** |
| **D6** Classification des erreurs | **A** : correction globale | `shared/http/errorHandler.js:26-128` (`SQLSTATE_REESSAYABLES`, classes 08 et 53, `classerPrismaConnu`, `InitializationError`) ; `Retry-After` posé seulement pour un 503 réessayable (`:224`) | `errorClassificationD6V1` (34) ; `errorHandlerVerrouV1` (4) ; `poolSaturationV1` (4) ; `errorCodeContract` (14) ; e2e DB-RC1 (forme réelle 55P03) | P1001, P1002, Init → 503 + RA 5 ; P1017, P1008 → 503 **sans** RA ; 40P01, 40001, P2034 → 503 + RA 1 ; 57014 → 503 + RA 5 ; 55P03 → 503 + RA 1 ; P2024, P2028 « Unable to start » → 503 + RA 2 ; P2028 expirée → 503 + RA 2 ; 23505 → 409 ; 22 et 23 → 422 ; SQLSTATE inconnu → 500 ; « lock timeout » dans un texte → **jamais** 503 ; aucune pile ni SQL dans la réponse (hors `NODE_ENV=development`) | **TESTÉ EN ISOLATION** (+ forme réelle 55P03 en e2e) |
| **D7** Audit Supabase | **C** : élargi, lecture seule | [AUDIT_SUPABASE_READONLY_SCOPE_V1.md](AUDIT_SUPABASE_READONLY_SCOPE_V1.md) : périmètre, requêtes, exclusions, protections, conditions d'arrêt | Aucun | Seuls des accès **privilégiés** existent (`postgres`, clé de service) ; l'environnement n'est pas identifiable avec certitude ; **aucune connexion établie** | **BLOQUÉ** (rôle d'audit en lecture seule requis) |

## Défauts de la revue revalidés

| ID | Revalidation | État |
|---|---|---|
| TX1-RC3a, collision d'identité | Code présent (`auth.service.js:395-406`) ; `revuePostCorrectionTx1Tx3V1` TX1-RC3a → 409, une trace, profil A intact | TESTÉ E2E |
| TX1-RC4, audit et rollback | `auditerDansTransaction` strict ; TX1-RC4 → rien validé, reprise 200 ; même garantie pour D1 (D1-8) | TESTÉ E2E |
| DB-RC1, classement du lock timeout | Remplacé par la classification D6 (SQLSTATE seul) ; cas négatifs testés | TESTÉ EN ISOLATION |
| DEF-LOGOUT | `signOut(jeton, 'local')` (`auth.service.js:573`) ; `revocationSocketsV1` RV-1 et RV-5 (une autre session reste active) | TESTÉ E2E (faux GoTrue fidèle à la portée) ; GoTrue réel NON VÉRIFIÉ |

## Défauts nouveaux trouvés et corrigés pendant ce mandat

| ID | Défaut | Avant | Après | État |
|---|---|---|---|---|
| TX3-M1 | Ajouts de membres simultanés : **perte de mise à jour** | 6 ajouts confirmés en 200, **4 perdus** | 6 sur 6 présents (A et B) | TESTÉ MULTI-PROCESSUS |
| TX3-M4 | Ajout d'un membre déjà présent : message système republié | Message répété | Aucun effet | TESTÉ E2E |
| D5-DEL | **Compte supprimé** (`deleteMe`) : connexion **200** avec jetons, et refresh possible | 200 | 403 ; refresh 401 | TESTÉ E2E |
| D5-ENUM | « Compte suspendu » révélé **avant** le mot de passe | 403 sans mot de passe | 401 avec un mauvais mot de passe | TESTÉ E2E |
| Audit d'ajout | L'ajout de membre n'était pas tracé, contrairement au retrait | — | `conversation.member.add` | TESTÉ E2E (indirect) |

## Hypothèse réfutée

**AUD-1.** Je soupçonnais un faux « 201 » à la création d'une exploitation quand son audit transactionnel échoue. La mesure (`auditTransactionnelV1`) donne un **500, et rien n'est enregistré** : l'enregistrement idempotent qui suit dans la transaction échoue lui aussi. `audit()` n'a donc **pas** été modifié.
