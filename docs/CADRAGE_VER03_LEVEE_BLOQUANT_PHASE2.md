# Cadrage VER-03 : levée du bloquant R1 (Phase 2 Web & Mobile V1)

- **Date :** 03/12/2026
- **Nature :** cadrage en lecture seule. Aucun code n'a été modifié. Ce document n'est pas commité.
- **Base analysée :** `main` = `origin/main` = `5dcd636aff630a58a576fe1f10ba81d77bc02979`
- **Objet :** rétablir une interface permettant de décider d'une demande de vérification. Le commit `5dcd636` a supprimé la dernière qui existait.

---

## 0. Synthèse

1. **La décision administrative sur une demande de vérification relève bien de V1.** L'inventaire du cahier des charges la nomme **VER-03** : « File de revue admin avec motif, notification, audit ». Le catalogue technique la répartit entre **VER-02** (instruction motivée) et **VER-05** (décision tracée).
2. **Le backend est complet et testé.** Il porte deux contrats montés, qui appliquent les **mêmes règles métier** (une seule fonction `review()`) et sont réservés aux **mêmes rôles** (`ADMIN`, `SUPER_ADMIN`).
3. **Aucune interface Web de décision n'existe depuis le 24/11/2026** (commit `c015a47`). La dernière interface Mobile a été retirée le 03/12/2026 (`5dcd636`). R1 aggrave donc un manque qui existait déjà côté Web.
4. **Un défaut antérieur a été découvert pendant ce cadrage.** La file de vérification Web s'affiche **toujours vide** : le client lit `result.data.items`, alors que le backend renvoie un tableau. Lever R1 sur le Web sans corriger ce point serait sans effet.
5. **Recommandation :**
   - **Scénario B** (Web et Mobile), imposé par la « Matrice officielle de répartition par plateforme » : « `ADMIN` — vérifications et alertes rapides sur Mobile ».
   - **Contrat de décision : `POST /admin/operations/verification/:id/moderate`.** Il délègue à `review()` et notifie **aussi en in-app**. Le seul envoi d'e-mail de `PATCH /admin/verifications/:id` n'atteint pas les producteurs inscrits par téléphone.
   - Ce choix est soumis à votre décision (§ 6, décision **D-R1-1**).

---

## 1. Documents de référence V1 utilisés

| Réf. | Document | Passage utilisé |
|---|---|---|
| [CDC-INV] | `medoc/CDC-INVENTAIRE.md` (« référence de l'audit », extrait du CDC v2.0 du 18/09/2026) | l. 78-82 : VER-01 à VER-05 ; **l. 80 : « VER-03 — M — File de revue admin avec motif, notification, audit »** |
| [REQ] | `medoc/REQUIREMENTS.md` (matrice générée) | l. 107-111 : VER-01 à VER-05, toutes V1 |
| [CAT] | `backend/scripts/check-requirements.mjs` | l. 93-97 : catalogue VER (numérotation décalée, voir § 2.1) |
| [RECETTE] | `medoc/GUIDE_RECETTE_V1.md` | l. 64-69, « Matrice officielle de répartition par plateforme » : **`ADMIN` — Web-first — « Administration détaillée sur le Web ; vérifications et alertes rapides sur Mobile »** ; `SUPER_ADMIN` : « cockpit de supervision rapide sur Mobile » |
| [D9] | `docs/DOSSIER_DECISIONS_V1_D1-D14_2026-12-02.md` | l. 265-272, D9 : la « file de vérification » est absente du tableau de bord Mobile ; références « V1 §9.3 (cohérence web et mobile) » et « V1 §10.3 » |
| [SA] | `flux/RAPPORT-CONFORMITE-SUPER-ADMIN.md` | l. 104 : U-M4-1, modération des flux dont les vérifications, via `Operations.tsx` / `operations.tsx` ; l. 107 : RG-M4-1, délégation à `verification.review` (APPROVED/REJECTED) |
| [PERM] | `backend/src/shared/permissions.js` | l. 24 `ADMIN_ROLES = ['ADMIN','SUPER_ADMIN']` ; l. 25 `MODERATION` ; l. 150 `verifications.create` ; l. 157 `verifications.read` ; **l. 158 `verifications.review: ADMIN_ROLES`** ; **l. 161 `admin.users: ADMIN_ROLES`** |
| [ROUTES] | `backend/src/routes/index.js` | l. 87 `/verifications` ; l. 95 `/admin/verifications` |
| [AUDIT-P2] | `docs/AUDIT_PREPROD_WEB_MOBILE_V1.md` ; rapport de contrôle final (R1 à R13) | constats WM-F7 et R1 |

**Limite.** Le cahier des charges source (CDC v2.0, cahier V1 §9.3 et §10.3) **n'est pas présent dans le dépôt**. Les exigences sont lues à travers ses extraits officiels ([CDC-INV], [REQ], [RECETTE], [D9]).

---

## 2. Exigences fonctionnelles VER-03

### 2.1 Incohérence de numérotation, à acter sans la corriger ici

| Exigence | [CDC-INV] (source CDC) | [REQ]/[CAT] (catalogue technique) |
|---|---|---|
| Statuts distincts / dépôt | VER-01, VER-02 | VER-01 « Demande déposée par le producteur » |
| **Revue admin motivée** | **VER-03** « file de revue admin avec motif, notification, audit » | **VER-02** « Instruction administrative motivée » + **VER-05** « Décision tracée et auditable » |
| Provenance déclaré ≠ vérifié | VER-04 | VER-03 |
| Aucun score global | VER-05 | VER-04 |

**Dans les deux numérotations, la revue administrative motivée est une exigence V1 de priorité M.** La suite du document suit [CDC-INV] (VER-03 = revue admin).

### 2.2 Exigences opposables

| # | Exigence | Source | Porté par le backend |
|---|---|---|---|
| E1 | Une **file** des demandes à instruire, consultable par l'administration | [CDC-INV] l. 80 | `GET /admin/verifications` (PENDING par défaut) |
| E2 | Une **décision** approuver / refuser | [CDC-INV] l. 80 ; [SA] l. 107 | `review()` : `APPROVED` / `REJECTED` |
| E3 | Un **motif** : obligatoire au refus | [CDC-INV] ; `verification.schema.js` l. 14-19 ; service l. 197-199 | oui |
| E4 | Une **notification** du demandeur | [CDC-INV] l. 80 ; service l. 251-263 (e-mail) ; `admin.operations.service.js` l. 99-114 (in-app) | oui (voir § 4.3) |
| E5 | Un **audit** atomique avec la décision | [REQ] VER-05 ; service l. 236-246 | oui (`verification.approve` / `verification.reject`) |
| E6 | Une **instruction par un tiers** : l'organisation demandeuse ne statue pas sur son dossier | [REQ] VER-02 ; service l. 189-194 | oui (403) |
| E7 | Une **décision unique** : pas de rejeu, pas d'écrasement concurrent | [REQ] VER-05 ; service l. 186, 207-219 | oui (409) |
| E8 | La **répercussion sur la ressource** : une exploitation approuvée passe au niveau vérifié | [REQ] VER-03 ; service l. 222-233 | oui (sujet `FARM` seulement) |
| E9 | La **disponibilité par plateforme** : ADMIN décide sur le Web (détaillé) et sur le Mobile (rapide) | [RECETTE] l. 69 ; [D9] (V1 §9.3) | côté client : **absent** (R1) |

---

## 3. Matrice des rôles et permissions (aucune création)

| Action | Permission | Rôles autorisés | Référence | MFA exigée ? |
|---|---|---|---|---|
| Déposer une demande | `verifications.create` | `PRODUCER` (FARMER, COOPERATIVE_ADMIN, COOPERATIVE_MEMBER, …) | [PERM] l. 150 | non |
| Consulter **ses** demandes | `verifications.read` | tous (`EVERYONE`) | [PERM] l. 157 | non |
| **Consulter la file** `GET /admin/verifications` | `verifications.review` | **ADMIN, SUPER_ADMIN** | [PERM] l. 158 ; `verification.routes.js` l. 31-36 | non |
| **Décider** via `PATCH /admin/verifications/:id` | `verifications.review` | **ADMIN, SUPER_ADMIN** | [PERM] l. 158 ; `verification.routes.js` l. 38-44 | non |
| **Décider** via `POST /admin/operations/verification/:id/moderate` | `admin.users` | **ADMIN, SUPER_ADMIN** | [PERM] l. 161 ; `admin.operations.routes.js` l. 43-51 | non |
| Lister ou consulter via `/admin/operations/verification[/:id]` | `admin.users` | ADMIN, SUPER_ADMIN | `admin.operations.routes.js` l. 20-38 | non |

**Constats :**

- **`MODERATOR` ne peut ni consulter la file ni décider.** Il n'est pas dans `ADMIN_ROLES`. La page « À propos » le cite pourtant parmi les rôles attribués en V1. **Aucune permission ne sera ajoutée** : ce serait une décision de gouvernance hors du périmètre de R1.
- Les deux contrats de décision visent **exactement les mêmes rôles**, avec des permissions distinctes mais équivalentes aujourd'hui.
- **Navigation client.**
  - Web : `/admin/verifications` n'a pas d'entrée dans `ADMIN_NAV_PERMISSIONS` et retombe donc sur `['admin.users']`, ce qui est cohérent.
  - Mobile : entrées existantes dans `space-nav.ts` l. 72 (« Utilisateurs à vérifier ») et l. 165 (« Comptes à vérifier »).

---

## 4. Analyse des contrats backend existants

### 4.1 `PATCH /admin/verifications/:id`

| Critère | Constat |
|---|---|
| Existence | **montée** : `routes/index.js` l. 95 → `verification.routes.js` l. 38 ; fixture anonyme `"PATCH /admin/verifications/:id": 401` |
| Middlewares | `authenticate`, `resolveTenant` (l. 29) → `authorize('verifications.review')` → `validate(verificationIdParam, 'params')` → `validate(reviewVerificationSchema)` |
| Schéma | `{ status: 'APPROVED'|'REJECTED', reason?: string ≤ 500 }` ; refine : **REJECTED ⇒ motif ≥ 5 caractères** (`verification.schema.js` l. 12-19) |
| Contrôleur | `verification.controller.js` l. 16-19 → `service.review` ; message « Décision enregistrée et notifiée » |
| Service | `verification.service.js` l. 183-266, `review()` |
| Transitions | **PENDING → APPROVED** ou **PENDING → REJECTED**, et seulement depuis PENDING (écriture conditionnelle `updateMany where status:'PENDING'`) |
| Effets | `reviewedBy`, `reviewedAt`, `reason` ; si APPROVED et sujet `FARM` : `farm.verificationStatus = level`, `verifiedAt`, `verifiedBy` ; audit `verification.approve` ou `verification.reject` dans **la même transaction** ; **e-mail** au créateur de l'organisation |
| Erreurs | 401 (sans jeton) ; 403 (permission) ; **403** organisation demandeuse = organisation active de l'instructeur ; 404 « Demande introuvable » ; **409** « Cette demande a déjà été traitée » (rejeu ou concurrence) ; 400 refus sans motif ; 422 schéma |
| Tests | `tests/req-v1.integration.test.mjs` l. 828 (VER-02 tiers + motif), l. 869 (répercussion), l. 891 (aucun score), l. 913 (rejeu 409), **au niveau du service** ; fixture de surface anonyme (401). **Aucun test HTTP authentifié de la route elle-même.** |

### 4.2 `POST /admin/operations/verification/:id/moderate`

| Critère | Constat |
|---|---|
| Existence | **montée** : `admin.routes.js` l. 190 `router.use('/operations', operationsRouter)` ; `admin.operations.routes.js` l. 43 |
| Middlewares | (routeur admin) `authenticate`, `resolveTenant` → `authorize('admin.users')` → `validate(entityIdParam, 'params')` → `validate(moderateSchema)` |
| Schéma | `entity ∈ ENTITES_MODERABLES = ['verification']` (l. 18, audit F-08 : listings et avis retirés en V2) ; `{ decision: 'approve'|'reject'|'suspend', reason: string 3..200 }`, **motif obligatoire pour toute décision** (l. 37-44) |
| Service | `admin.operations.service.js` l. 92-130, `moderate()` → `ROUTES.verification.appliquer` (l. 38-46) → **`review()`, la même fonction qu'en § 4.1**, avec `approve → APPROVED` et `reject → REJECTED` ; `suspend` → **400** explicite |
| Transitions | identiques à § 4.1 (mêmes gardes : PENDING, tiers, 409, audit) |
| Effets supplémentaires | **notification in-app** du propriétaire (`notify`, type `moderation.verification`, l. 99-114 ; un échec de remise est journalisé sans annuler la décision) ; réponse `{ entity, id, decision, notified, before, after, result }` |
| Erreurs | celles de § 4.1, plus 400 `suspend`, 422 motif < 3 caractères ou entité inconnue, 404 « Élément introuvable » |
| Tests | `tests/adminOperations.test.mjs` l. 68 (approve → APPROVED ; suspend refusé), l. 90 (file), l. 113 (négatifs : motif, entité, élément absent), **inclus dans `test:v1`** ; `tests/e2e/adminOperations.e2e.test.mjs` l. 112 (« vérification approuvée puis suspension refusée ; refus et négatifs »). **Réserve :** [D9] l. 889 signale que ce test E2E dépendait d'une annonce V2. À revérifier lors de la correction. |

### 4.3 Quel contrat est le contrat V1 applicable ?

Les deux routes sont V1, montées, et aboutissent à **la même règle métier** (`review()`). Le critère qui les départage est **E4, la notification**.

- `review()` notifie **par e-mail uniquement**, à `profile.email` du créateur de l'organisation (l. 254-264).
- Un compte créé **par téléphone seul** reçoit l'adresse technique `<numéro>@phone.agrikonnect.local` (`auth.service.js` l. 57, 172, 1034). Aucun code ne filtre ces adresses avant l'envoi : **le producteur n'est donc jamais prévenu** si la décision passe par `PATCH /admin/verifications/:id`.
- `POST …/moderate` ajoute une **notification in-app**, que reçoit tout compte, e-mail ou téléphone. C'est la seule route qui couvre E4 pour toute la population V1, dont l'inscription par téléphone est un parcours V1.

**Conclusion.** Le contrat de décision V1 le plus conforme est **`POST /admin/operations/verification/:id/moderate`**. La file reste lue par **`GET /admin/verifications`**, déjà utilisée par les deux écrans : elle filtre sur PENDING par défaut et inclut les métadonnées des pièces. **Aucune route backend n'est modifiée.**

Contrepartie à accepter : le motif devient obligatoire **aussi pour approuver** (≥ 3 caractères), et le refus admet un motif plus court (3 au lieu de 5) dans la limite de 200 caractères. C'est plus strict que le schéma du module VER, jamais plus permissif.

---

## 5. Comparaison des scénarios

### 5.0 État actuel des clients (constaté)

| Élément | Web | Mobile |
|---|---|---|
| Écran file | `pages/admin/Verifications.tsx` (32 l.) | `app/admin/verifications.tsx` (50 l.) |
| Lecture de la file | **défaut antérieur** : `fetch` retourne `result.data.items` (l. 19) alors que `paginated()` (`backend/src/shared/http/response.js` l. 31-40) place le **tableau** dans `data`. `ResourcePage` (l. 73-78) retombe alors sur `[]`, et **la file paraît toujours vide** | correcte (`r.data`, type `Verification[]`) |
| Statut affiché | `StatusChip` | **défaut mineur** : couleur « succès » sur `'VERIFIED'`, valeur inexistante (le statut réel est `APPROVED`) (l. 39) |
| Action de décision | **aucune** (depuis `c015a47`, 24/11) | **aucune** (depuis `5dcd636`, 03/12) |
| Méthodes client déjà présentes | `adminApi.moderateOperation` (`endpoints.ts` l. 650) ; `verificationApi.decide` (l. 512, payload non typé) | `adminApi.moderateOperation` (l. 635) ; `verificationApi.decide` (l. 509) |
| Type `Verification.documents` | `Array<{id, kind, status}>` : **ne correspond pas** au backend (`documents[].document{id,name,category,mimeType,storageKey}`) | même écart |

**Historique** (`git log -S`) :

- `e10e28c` : écrans `reviewer/*` (Web et Mobile) et `admin/Operations` (Web et Mobile) ;
- `5dc44fa` : écrans `reviewer` retirés ;
- `c015a47` : `Operations.tsx` Web retiré comme « orphelin V2-V5 » ;
- `5dcd636` : `operations.tsx` Mobile retiré.

### 5.1 Scénario A : Web uniquement

| | |
|---|---|
| Portée | Rendre la file Web exacte et y ajouter, pour chaque demande PENDING : Approuver / Refuser + motif → `adminApi.moderateOperation('verification', id, …)` |
| Conformité | E1 à E8 couverts sur le Web. **E9 non couvert** : la matrice [RECETTE] et la cohérence V1 §9.3 ([D9]) attendent la décision « rapide » sur Mobile pour `ADMIN` |
| Fichiers | voir § 7 (lot Web) |
| Risques | Écart de parité assumé. Les entrées Mobile « Comptes à vérifier » mènent toujours à une liste sans action, ce qui ressemble à une fonction promise mais non tenue |
| Effort | faible |

### 5.2 Scénario B : Web et Mobile (recommandé)

| | |
|---|---|
| Portée | Scénario A, plus les mêmes actions sur l'écran Mobile existant, avec **la même logique pure partagée**, byte-identique sur les deux plateformes : règles de motif, correspondance décision → contrat, libellés d'erreur |
| Conformité | E1 à E9 couverts |
| Justification | [RECETTE] l. 69 (« vérifications et alertes rapides sur Mobile » pour ADMIN) ; [D9] (cohérence Web/Mobile, V1 §9.3) ; navigation Mobile déjà exposée (`space-nav.ts` l. 72, 165) ; méthode client déjà présente |
| Ce que B **ne fait pas** | Ne rétablit pas `admin/operations.tsx` (écran multi-entités, chargé de libellés V2), ni pause et reprise des tâches, ni les écrans `reviewer` |
| Risques | deux plateformes à tester ; contrôle visuel sur appareil non réalisable dans ce cadre (voir § 9) |
| Effort | modéré |

---

## 6. Proposition technique recommandée (scénario B)

### Décision à valider (D-R1-1) : le contrat de décision

- **Recommandé : `POST /admin/operations/verification/:id/moderate`**, pour la notification in-app (§ 4.3).
- Alternative : `PATCH /admin/verifications/:id`, contrat propre au module VER, motif facultatif à l'approbation. Elle laisse **E4 non tenue pour les comptes « téléphone »**.

### Comportement cible, identique sur Web et Mobile

1. **File.** `GET /admin/verifications` (`verificationApi.adminQueue`), lecture du **tableau** `data` et du total `meta.total`. Par défaut PENDING. Filtre de statut facultatif parmi les valeurs du schéma : `PENDING | APPROVED | REJECTED`.
2. **Carte d'une demande.** Sujet (`subjectType`, `subjectId`), niveau, organisation, date, statut, et liste des **noms** de pièces jointes (métadonnées déjà renvoyées). **Pas d'ouverture du fichier** : aucune route V1 ne délivre une URL signée de document à un administrateur (voir § 9).
3. **Actions**, seulement si `status === 'PENDING'` **et** permission `admin.users` présente. Le serveur reste juge : 403 si absente.
   - Champ **motif** obligatoire, 3 à 200 caractères, et 5 caractères minimum au refus, pour rester compatible avec la règle VER-02 du module.
   - Boutons **Approuver** / **Refuser**. **Pas de « Suspendre »** (400 côté serveur pour les vérifications).
   - Confirmation avant envoi. Bouton désactivé pendant l'envoi, ce qui évite le double clic ; le serveur répond de toute façon 409 au second.
4. **Après succès.** Invalidation de `queryKeys.verifications.queue(…)` et des clés du tableau de bord admin (compteur « Comptes à vérifier »). Message « Décision enregistrée ».
5. **Erreurs** (contrat `RequestError` existant, sans nouveau code) :
   - 403 (tiers, ou permission) → message serveur ;
   - 404 → « Demande introuvable » puis rafraîchissement ;
   - 409 → « Déjà traitée » puis rafraîchissement ;
   - 400/422 → message du serveur ou erreur de champ `reason` ;
   - 0 (réseau) → message réseau traduit.

   Sur Mobile, la décision est **en ligne uniquement** : pas de mise en file hors ligne, conformément à [D9] l. 819 (« administration : ONLINE-ONLY »).
6. **Module pur partagé** `lib/decision-verification.ts`, byte-identique Web et Mobile, testé et soumis à un contrôle de parité. Il contient :
   - `motifValide(decision, motif)` ;
   - `corpsDecision(decision, motif)` → `{ decision: 'approve'|'reject', reason }` ;
   - `peutDecider(statut, permissions)`.
7. **Ce qui n'est pas modifié :** les routes et schémas backend, `permissions.js`, les rôles, `eas.json`, Supabase, le temps réel, MapPage, et les autres corrections de la Phase 2.

---

## 7. Liste exacte des fichiers concernés (prévisionnelle)

### Lot Web (scénarios A et B)

| Fichier | Nature |
|---|---|
| `apps/web/src/pages/admin/Verifications.tsx` | **modifié** : lecture `result.data` (défaut antérieur), actions Approuver / Refuser + motif, états de chargement et d'erreur |
| `apps/web/src/lib/decision-verification.ts` | **nouveau** (module pur partagé) |
| `apps/web/src/services/types.ts` | **modifié, type client seulement** : `Verification.documents` aligné sur la réponse réelle (aucun changement d'API) |
| `apps/web/src/i18n/ui.fr.ts`, `ui.en.ts` | **réutilisation** des clés existantes (`approuver`, `refuser`, `motifDeLaDecisionObligatoire`, `motifEcritIndispensablePourTouteDecision`, …) ; ajout seulement pour les messages 409/403 si aucune clé n'existe |
| `apps/web/tests/admin-verifications.test.tsx` | **nouveau** |

### Lot Mobile (scénario B seulement)

| Fichier | Nature |
|---|---|
| `apps/Mobile/src/app/admin/verifications.tsx` | **modifié** : actions + motif ; correction de la couleur `VERIFIED` → `APPROVED` |
| `apps/Mobile/src/lib/decision-verification.ts` | **nouveau** (copie exacte du module Web) |
| `apps/Mobile/src/services/api/types.ts` | **modifié, type client seulement** (`documents`) |
| `apps/Mobile/tests/decision-verification.test.mts` | **nouveau** |

### Fichiers explicitement non touchés

`backend/**`, `apps/Mobile/eas.json`, `app.json`, `app.config.ts`, `render.yaml`, `apps/web/src/pages/public/MapPage.tsx`, `services/realtime.ts`, `permissions.js`, et tout fichier ACADEMIA ou Marketplace. `gerenere.md` reste hors commit.

---

## 8. Plan de tests et critères d'acceptation

### Tests automatisés à ajouter

| # | Test | Plateforme | Preuve attendue |
|---|---|---|---|
| T1 | La file affiche les demandes quand l'API renvoie `data: [ … ]`, ce qui **régresse si on relit `data.items`** | Web (vitest, API simulée) | n lignes rendues pour n demandes |
| T2 | « Approuver » envoie `POST /admin/operations/verification/:id/moderate` avec `{ decision:'approve', reason }` | Web | URL, méthode et corps exacts |
| T3 | « Refuser » sans motif ou avec moins de 5 caractères : bouton inactif, aucun appel | Web + Mobile (module pur) | 0 appel |
| T4 | Pas d'action « suspendre » ; aucune action sur une demande non PENDING | Web + Mobile | absence des boutons |
| T5 | 409 → message « déjà traitée » et rafraîchissement de la file | Web | invalidation observée |
| T6 | 403 (tiers) → message serveur affiché | Web | texte serveur |
| T7 | Succès → invalidation `verifications.queue` et clés du tableau de bord admin | Web | appels `invalidateQueries` |
| T8 | `decision-verification.ts` byte-identique Web/Mobile ; règles de motif alignées sur `moderateSchema` (lecture du fichier backend) | Mobile (node:test) | égalité + regex sur le schéma |
| T9 | L'écran Mobile utilise `adminApi.moderateOperation('verification', …)` et le module partagé ; aucune mise en file hors ligne | Mobile | analyse du source |
| T10 | Non-régression : suites complètes Web (80 + n) et Mobile (392 + n), `tsc`, `vite build`, `expo-doctor` 20/20, backend `npm run test:v1` (non modifié, contrôle seulement) | toutes | 0 échec |

### Critères d'acceptation

- **CA1.** Un ADMIN ou SUPER_ADMIN voit les demandes PENDING réelles sur le **Web** et sur le **Mobile**.
- **CA2.** Il peut approuver ou refuser, avec un motif conforme, sur les deux plateformes. La décision est auditée (`verification.approve` / `verification.reject`) et le demandeur reçoit une notification **in-app** (plus l'e-mail s'il en a un vrai).
- **CA3.** Un autre rôle n'a ni accès à l'écran ni actions possibles, et le serveur répond 403 en cas de tentative directe.
- **CA4.** Une demande de sa propre organisation est refusée (403) avec un message clair. Une demande déjà traitée donne 409 sans écrasement.
- **CA5.** Aucune modification hors des fichiers listés au § 7. Les contrats API, permissions, configurations EAS et Supabase et le temps réel sont inchangés.
- **CA6.** Toutes les vérifications de T10 sont vertes. Les réserves R2 à R13 restent documentées comme **non levées**.
- **CA7, recette manuelle (non automatisable ici).** Un parcours réel sur l'API de préproduction : dépôt par un FARMER (compte téléphone), décision par un ADMIN sur le Web puis sur le Mobile, réception de la notification in-app. **Tant que CA7 n'est pas exécuté, la fonction est « conforme dans le code », pas « validée opérationnellement ».**

---

## 9. Risques et dépendances

| # | Risque ou dépendance | Effet | Traitement proposé |
|---|---|---|---|
| RK1 | **Aucune route V1 ne délivre les pièces privées à l'administrateur** (seules les métadonnées sont dans la file) | décision sans consultation du fichier | hors de R1 (backend fermé) ; **à arbitrer** : réserve fonctionnelle VER-02/VER-03 |
| RK2 | `review()` ne répercute APPROVED que sur les sujets `FARM` ; rien pour PROFILE, ORGANIZATION ou COOPERATIVE | statut du profil inchangé après approbation | comportement backend existant ; à documenter, **pas à corriger ici** |
| RK3 | `MODERATOR` est affiché comme rôle V1 mais n'a pas `verifications.review` | attente possible d'un modérateur instructeur | aucune permission ajoutée ; décision de gouvernance distincte |
| RK4 | Notification par e-mail inopérante pour les comptes « téléphone » si la route `PATCH` est retenue | E4 non tenue pour ces comptes | justifie D-R1-1 (route `operations`) |
| RK5 | Le test E2E `adminOperations` (l. 112) a dépendu d'une annonce V2 ([D9] l. 889) | couverture HTTP incertaine | à réexécuter et rapporter lors de la correction, sans modification backend |
| RK6 | Pas de MFA exigée pour décider | aucun, conforme au backend actuel | aucun |
| RK7 | Rendu Mobile non vérifiable sur appareil dans ce cadre | défaut visuel possible | recette CA7 |
| RK8 | Notification in-app visible seulement à l'ouverture de l'app (temps réel désactivé) | délai de prise de connaissance | conforme à R4 et R10 ; inchangé |
| RK9 | Dépendances | décision D-R1-1 ; autorisation de modifier les fichiers du § 7 | — |

---

## 10. Impact sur le commit `5dcd636`

- **Aucun revert.** `5dcd636` reste valide pour W-H1 à WM-F9. Le seul effet indésirable est la disparition de `admin/operations.tsx`.
- **Aucune restauration** de `admin/operations.tsx` : écran multi-entités, avec libellés V2 (annonces, avis) et sans équivalent Web. Le besoin V1 est couvert plus simplement dans les écrans **Vérifications** existants.
- **Le test `perimetre-v1`** (liste `ECRANS_RETIRES`, qui contient `app/admin/operations.tsx`) reste vrai, sans modification.
- **Nouveau commit, additif**, limité aux fichiers du § 7. Le diff attendu est de l'ordre de 300 à 450 lignes, tests compris.
- **Documentation après correction :**
  - mettre à jour la section WM-F7 de `docs/AUDIT_PREPROD_WEB_MOBILE_V1.md` (« jobs » et « operations » n'étaient pas statiques ; la décision VER est rétablie dans Vérifications) ;
  - marquer R1 comme levé dans le rapport de clôture ;
  - laisser R2 à R13 ouvertes ;
  - ajouter RK1 à RK3 aux réserves.
- **Défaut antérieur corrigé au passage** (file Web toujours vide) : indispensable pour E1. Il sera signalé à part dans le rapport, comme **antérieur à la Phase 2**.

---

## Décisions demandées

| Id | Question | Recommandation |
|---|---|---|
| **D-R1-1** | Contrat de décision | `POST /admin/operations/verification/:id/moderate` (notification in-app pour tous) |
| **D-R1-2** | Scénario | **B** (Web + Mobile), justifié par [RECETTE] l. 69 et [D9] (V1 §9.3) |
| **D-R1-3** | Correction incluse de la lecture de la file Web (défaut antérieur) | **Oui**, condition de E1 |
| **D-R1-4** | Traitement de RK1 (accès aux pièces), RK2 (répercussion hors FARM), RK3 (MODERATOR) | Réserves documentées, hors du périmètre de R1 |
