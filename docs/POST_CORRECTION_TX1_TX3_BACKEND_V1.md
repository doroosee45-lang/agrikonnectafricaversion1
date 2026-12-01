# Post-correction TX-1 et TX-3 : Backend V1, décisions D1 à D7 (27/11/2026)

**Destinataire :** responsable du projet et architecte logiciel.
**Périmètre :** Backend V1 uniquement.
**Autorisation :** modifications locales du code Backend et des tests, sans migration.

**Ce qui n'a pas été fait :**
- aucune migration ;
- aucune opération sur Supabase réel ;
- aucun déploiement ;
- aucun commit, push, fusion ni changement de branche.

**Documents liés :**
- [MATRICE_DECISIONS_D1_D7_BACKEND_V1.md](MATRICE_DECISIONS_D1_D7_BACKEND_V1.md) ;
- [PREUVES_TESTS_TX1_TX3_V1.md](PREUVES_TESTS_TX1_TX3_V1.md) ;
- [AUDIT_SUPABASE_READONLY_SCOPE_V1.md](AUDIT_SUPABASE_READONLY_SCOPE_V1.md) ;
- [REGISTRE_RISQUES_BACKEND_V1_TX1_TX3.md](REGISTRE_RISQUES_BACKEND_V1_TX1_TX3.md).

## 1. Résumé exécutif

- **D1 à D6 sont implémentés et testés sur le banc** : PostgreSQL embarqué isolé, faux GoTrue, deux processus Backend pour les tests de concurrence.
- **D7 est BLOQUÉ** : seuls des accès privilégiés existent (rôle `postgres`, clé de service). Aucun audit réel n'a été tenté, et le périmètre ainsi que la demande d'accès en lecture seule sont rédigés.
- **Défauts nouveaux trouvés et corrigés :**
  - **perte d'ajouts de membres** en concurrence : 4 ajouts sur 6 perdus, mesuré ;
  - **compte supprimé qui se connectait** (200 avec jetons) ;
  - **statut « suspendu » révélé avant le mot de passe** ;
  - message système d'ajout répété ;
  - ajout de membre non tracé ;
  - révocation `global` déclenchée sur un compte simplement suspendu : effet de bord de la correction précédente, révélé par `adminUsers`.
- **Hypothèse réfutée par la mesure** : faux « 201 » d'une création d'exploitation dont l'audit échoue. `audit()` n'a donc pas été modifié.
- **Rien n'est VALIDÉ AVEC PREUVES en environnement réel.**

## 2. État initial (vérifié)

| Élément | Valeur |
|---|---|
| Dépôt | `D:\AGRIKONNECT\Soupabase\Nouveau dossier\V1\agrikonnect-africa-final` |
| Branche | `feature/push-fcm` |
| `HEAD` | `0676118` |
| `git status --porcelain` | **109** entrées ; rien d'indexé ; aucun remisage |
| Instantané | Empreinte SHA-256 de chacun des 170 fichiers modifiés ou non suivis, enregistrée **avant** toute modification (`scratchpad/mandat/empreintes-initiales.txt`) |
| 7 fichiers protégés | Empreintes `0e26aad8d0cf`, `37561313d34b`, `d6498d99ad29`, `c587ad02e3a8`, `2a181a93de82`, `60a777a7252a`, `b7c55adf9886` : identiques au début et à la fin |
| Services | Base réelle et Supabase réel **injoignables** pendant les tests ; serveurs de développement (Vite, Expo, Backend local) laissés intacts |

## 3. État final

| Élément | Valeur |
|---|---|
| Branche, `HEAD` | `feature/push-fcm`, `0676118` (inchangés) |
| `git status --porcelain` | **125** entrées : 109 + 16 de ce mandat |
| Comparaison avec l'instantané | **Seuls** les fichiers listés au §4 ont changé ; **aucun** fichier n'a disparu ; les 7 fichiers protégés ont des empreintes identiques |
| Migrations, `prisma/` | Aucune modification |

## 4. Fichiers modifiés par ce mandat

Les fichiers **suivis** par Git qui étaient intacts avant ce mandat sont marqués « (était intact) ». Les autres contenaient déjà mes modifications des lots précédents : le diff a été examiné avant chaque changement ciblé.

| Fichier | Problème | Correction | Tests |
|---|---|---|---|
| `backend/src/middleware/auth.js` | Règle d'accès dispersée entre le middleware, la connexion et le refresh (D5) | `refusAccesProfil` unique (ligne 29) : seul `ACTIVE` ouvre une session ; message identique pour SUSPENDED et DELETED | D5-1 à D5-3, `authShortcut` 16/16 |
| `backend/src/modules/auth/auth.service.js` | D5 : statut révélé avant le mot de passe ; compte DELETED connecté ; refresh sans contrôle. D1 : aucune demande enregistrée. Effet de bord : révocation `global` d'un compte suspendu. | Plus aucun statut avant le mot de passe (342) ; règle unique après (476) ; refresh strict (531, session fermée, réponse générique) ; registre D1 (`ACTIONS_RECUPERATION`, `cycleDeRecuperation`, `verrouillerCompte`, `enregistrerDemandeRecuperation`) ; `porteeRevocation` (`global` si le compte n'est pas résolu, `local` s'il est suspendu ou supprimé) | D1-*, D5-*, TX1-*, `adminUsers` 14/14 |
| `backend/src/modules/auth/auth.controller.js` (était intact) | Le refresh ne recevait pas la requête (audit) | `service.refresh(req.body, req)` | D5 |
| `backend/src/modules/admin/recuperation.service.js` (nouveau) | D1 inexistant | Procédure renforcée (§5) | D1-1 à D1-10 |
| `backend/src/modules/admin/admin.routes.js` (était intact) | D1 sans routes | `GET /admin/recoveries/:id`, `POST …/approvals`, `POST …/refusal`, sous `requireSuperAdmin` | D1-* |
| `backend/src/modules/messaging/messaging.service.js` | D2 et D3 absents ; ajout et retrait de membres sans verrou (perte de mise à jour mesurée) ; message d'ajout répété ; ajout non tracé | Rejets sans motif (366) ; `reused`, `partial`, `rejectedParticipantOrgIds` (429) ; `modifierMembresGroupe` (453) : même verrou d'identité que la création, attente bornée, relecture en transaction ; ajout sans effet si le membre est déjà présent, et audit `conversation.member.add` ; ordre des contrôles 404, puis 403, puis organisation **conservé** | `groupesD2D3D4V1` 13/13 |
| `backend/src/modules/messaging/messaging.routes.js` (était intact) | Toujours 201 | 200 si réutilisé, 201 si créé ; message « partiel » | D3-* |
| `backend/src/shared/http/errorHandler.js` | D6 : indisponibilités en 422 ; classement par texte | Classement par **code Prisma et SQLSTATE** ; `Retry-After` uniquement pour un 503 réessayable | `errorClassificationD6V1` 34/34 |
| `backend/tests/errorClassificationD6V1.test.mjs` (nouveau) | — | 34 cas D6 | — |
| `backend/tests/e2e/recuperationRefreshD1D5V1.e2e.test.mjs` (nouveau) | — | D1 et D5 | — |
| `backend/tests/e2e/groupesD2D3D4V1.e2e.test.mjs` (nouveau) | — | D2, D3, D4, TX3-M1 à M5 (multi-processus) | — |
| `backend/tests/e2e/auditTransactionnelV1.e2e.test.mjs` (nouveau) | — | AUD-1 (hypothèse réfutée) | — |
| Tests existants adaptés | Voir §8 | — | — |
| `docs/` | 5 documents | — | — |

## 5. D1 : procédure de récupération renforcée

**Implémentée** dans `recuperation.service.js`, routes sous `requireSuperAdmin`.

**Registre.** Aucune migration n'étant autorisée, les étapes sont des entrées de `audit_logs`, une table existante où l'on ne fait qu'ajouter des lignes :
- `auth.recovery.requested` (l'utilisateur) ;
- `auth.recovery.approved` (×2) ;
- `auth.recovery.refused` ;
- `auth.recovery.resolved`.

Un **cycle** commence après le dernier refus ou la dernière résolution. Toutes les étapes s'exécutent dans **une transaction**, sous le verrou du compte avec attente bornée, et avec un audit **strict** (un échec d'audit annule tout).

**Contrôles :**

| Contrôle | Où |
|---|---|
| SUPER_ADMIN, avec MFA activée et preuve MFA de session | `requireSuperAdmin` (route) |
| MFA **fraîche** : code vérifié à la requête | `assertMfa`, avant toute lecture |
| Deux administrateurs **distincts**, sur la **même proposition** | Le même administrateur deux fois → 409 ; une proposition divergente → 409 |
| Un administrateur ne traite pas son propre compte | Règle du service |
| Identité | Demande de l'utilisateur **dans le cycle**, créée quand il prouve son mot de passe ; canal confirmé côté Supabase à cet instant ; le canal cité par l'administrateur doit être confirmé |
| Historique | Trace `auth.profile.recovery_pending` obligatoire |
| Type | 7 types en libre-service ; COOPERATIVE_ADMIN exige un nom de coopérative ; pas de nom de coopérative pour un autre type |
| Organisation | **Nouvelle seulement** (`organizationId` interdit par le schéma) ; aucune adhésion ni organisation antérieure |
| Conflits | E-mail ou téléphone portés par un autre profil → 409 |
| Approbations | Valables 72 h |

**Résultat de la seconde approbation** : création de l'organisation (règle unique `creerEspaceDuCompte`), statut `ACTIVE`, trace `resolved` avec les deux approbateurs, **dans la même transaction**.

**Limites :**
- registre dans `audit_logs` (R-01) ;
- comptes « rejetés » et « en conflit », qui n'ont pas de profil, non couverts (R-03) ;
- conflit e-mail ou téléphone non reproductible en test tant que la base garantit l'unicité ;
- preuve d'identité dépendante du réglage réel de confirmation d'adresse (R-02).

## 6. D2 à D6 : résumé

Le détail est dans la matrice des décisions.

- **D2** : création partielle. Rejets renvoyés **sans motif** (identifiants envoyés par le client, dédupliqués). Aucun participant retenu → aucun groupe. Réponse = base.
- **D3** : 201 avec `reused: false`, ou 200 avec `reused: true`. Prouvé sur 2 processus avec 20 demandes : 1 création, 19 réutilisations.
- **D4** : aucune relation préalable ; règles de pays et de droits conservées ; aucun accès aux ressources privées d'un membre (404).
- **D5** : règle d'accès unique ; refresh refusé pour un profil absent, suspendu, supprimé ou en récupération ; réponse générique ; nouvelle session fermée.
- **D6** : classification par codes structurés ; 503 pour les indisponibilités temporaires ; aucune heuristique sur le texte, sauf pour **deux libellés 503** de P2028, sans enjeu de sécurité.

## 7. Défauts revalidés

| ID | Revalidation |
|---|---|
| TX1-RC3a | Code présent ; testé (409, une trace, profil A intact) |
| TX1-RC4 | Audit strict ; testé (rien validé) ; même garantie pour D1-8 |
| DB-RC1 | Absorbé par D6 ; testé, cas positifs et négatifs |
| DEF-LOGOUT | Portée `local` ; testé (RV-1, RV-5) |

## 8. Tests existants modifiés (aucune assertion affaiblie)

| Test | Avant | Après | Justification |
|---|---|---|---|
| `poolSaturationV1` POOL-1c | P2028 expirée → 422 | → 503 `DB_TRANSACTION_TIMEOUT`, `Retry-After: 2` | Décision D6 |
| `poolSaturationV1` POOL-1d | P2034 pris comme « code inconnu » → 422 | Code réellement inconnu (P2099) → 422 ; P2034 → 503 | P2034 est un conflit d'écriture ou un interblocage (D6) |
| `errorHandlerVerrouV1` | Aucun `Retry-After` pour 40P01 et 57014 ; P2028 expirée → 422 | Réessayables (D6) ; aucun `Retry-After` pour 23505, 23503, 42P01 | Décision D6 |
| `transactionsV1` TX-3, `revueFinaleV1` (utilitaire et TX3-2), `arbitragesStabilisationV1` TX3-4 à 7b, `tx1tx3CorrectionsV1` TX3-C4a, `revuePostCorrectionTx1Tx3V1` TX3-RC1 et DB-RC2b | Tout appel → 201 | 201 + `reused: false` **ou** 200 + `reused: true`, **plus** l'assertion « une seule création par identité » | Décision D3 : assertions **renforcées** |
| `recuperationRefreshD1D5V1` D1-5 (nouveau) | — | Confirmation automatique du faux GoTrue désactivée pour le cas « canal non confirmé » | Le faux GoTrue confirme l'adresse à la connexion par défaut |
| `groupesD2D3D4V1` D4 (nouveau) | — | Identifiant de la ferme lu dans `data.farm.id` ; assertions rendues inconditionnelles | Erreur de rédaction de mon test |

Aucun test supprimé, désactivé ni passé en `skip`.

## 9. Audit transversal (§8 du mandat)

| Constat | Niveau | Suite donnée |
|---|---|---|
| `audit()` dans une transaction (farms, plots, productions) | **Hypothèse réfutée** : AUD-1 → 500, rien enregistré | Non modifié ; test conservé |
| `return null` dans les étapes non bloquantes de l'inscription et dans `ensureBusinessConversationSafe` | Volontaires et journalisés | — |
| `signOut(…).catch(() => {})` dans `verifyCurrentPassword` | Échec de révocation d'une session de contrôle avalé (préexistant) | Documenté |
| Autres verrous bloquants (TX-2, tâches, idempotence) | Non bornés | R-12, hors périmètre |
| Pile d'appel renvoyée si `NODE_ENV=development` | Préexistant ; c'est la valeur du `.env` local | R-10 |
| `DELETE /conversations/:id/members/:orgId` sans validation du paramètre | Préexistant (l'appartenance est contrôlée ensuite) | Documenté |
| `curseurStableS2Dossier` S2-c3 : course dans le test (`fin` non encore affecté sous charge) | Fragilité du **test**, fichier intact depuis `188e4e9` | Documenté, non modifié |
| `curseurStableS2Dossier` S2-d : 200 lignes concurrentes « perdues » lors d'une exécution sous forte charge, puis 3 réussites sur 3 | Cohérent avec la borne `xmin` retenue par une transaction ouverte (retard, §8 du dossier S2), et un test qui n'attend pas la borne | À couvrir lors de l'implémentation S2 (interdite ici) |

## 10. NON PROUVÉ / NON VALIDÉ

- **Supabase réel non audité** (D7 bloqué) : RLS, PostgREST, Storage, état des comptes.
- **GoTrue réel non testé** : révocation `global` et `local`, `getUser` après révocation, rafraîchissement, confirmation d'adresse.
- **PgBouncer non testé** ; tests sur **une machine, 2 processus**, PostgreSQL direct.
- **Charge réelle** non testée.
- **Web et Mobile** : l'affichage de D2 (`partial`, rejets) et de D3 n'est pas implémenté (hors périmètre).
- **Android** : non concerné par ce mandat, non testé.
- **OpenAPI** : les 3 routes D1 n'y figurent pas (`check:mounts`).
- **Conflit d'identité D1** : non reproductible tant que la base garantit l'unicité.

## 11. Verdict

### **CORRECTIONS TERMINÉES : VALIDATION INCOMPLÈTE**

- D1 à D6 et les quatre défauts revalidés sont corrigés et **testés** : en isolation, en e2e et en multi-processus sur le banc.
- La validation est **incomplète** :
  - D7 est bloqué faute d'un accès en lecture seule ;
  - rien n'est vérifié sur Supabase, GoTrue ou PgBouncer réels ;
  - l'affichage client de D2 et D3 est hors périmètre ;
  - plusieurs risques restent ouverts (registre).

**Ce verdict n'autorise ni production, ni migration, ni déploiement.**

## 12. Prochaines actions recommandées (non exécutées)

1. Créer le rôle d'audit en lecture seule (périmètre D7 §2), confirmer le projet, puis autoriser l'audit.
2. Préproduction : vérifier la révocation GoTrue, la confirmation d'adresse, PgBouncer et la charge.
3. Décider du sort des comptes « rejetés » et « en conflit » (R-03).
4. Envisager une table dédiée aux dossiers de récupération, par une migration autorisée (R-01).
5. Mettre à jour les clients Web et Mobile pour afficher D2 et D3.
6. Régénérer le contrat OpenAPI (routes D1).
7. Borner les autres verrous bloquants (R-12), après analyse.
8. Corriger la course du test S2-c3, puis couvrir la borne `xmin` dans la future implémentation S2.
9. Vérifier `NODE_ENV=production` au déploiement (R-10).
