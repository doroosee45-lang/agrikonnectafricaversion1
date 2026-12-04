# CADRAGE TECHNIQUE (LECTURE SEULE) — N2 ET TYPE `VerificationQueue` — PHASE 2 V1

- **Date :** 2026-12-03
- **Nature :** lecture seule. Aucun fichier de code n'a été modifié, aucun commit créé, aucune opération distante effectuée. Ce rapport est le seul fichier créé.
- **Statut :** ce cadrage ne vaut **pas** autorisation d'implémentation.

**Légende utilisée dans ce rapport :**

- **[CONFIRMÉ]** : fait établi par lecture du code ou du schéma, avec une référence `fichier:ligne`.
- **[HYPOTHÈSE]** : déduction non vérifiée par exécution.
- **[DÉCISION]** : arbitrage métier à prendre par le donneur d'ordre.

---

## 1. Contexte et commits de référence

| Élément | Valeur |
|---|---|
| Branche | `main`, `[ahead 2]` sur `origin/main` |
| `HEAD` (N1) | `3b823241e6f614c08324a90db282c5d8da4a4c5f` |
| `HEAD~1` (R1) | `a057385632b99e6e1e100f783e07bfd4f4d54c95` |
| `origin/main` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Origine des constats | `docs/RAPPORT_CORRECTION_N1_DASHBOARD_ADMIN_V1.md` §11 |

Les deux constats à cadrer sont :

- **N2 :** le tableau de bord admin Web compare `v.status === 'VERIFIED'`.
- **`VerificationQueue` :** ce type client Web décrit `{ items, total, page, limit }`.

**Résultat principal du cadrage.** L'analyse demandée (« autres composants utilisant la même convention ») montre que la valeur `'VERIFIED'` est employée côté client pour **deux notions distinctes** :

1. **Le statut d'une DEMANDE** (`Verification.status`). Le contrat est `PENDING | APPROVED | REJECTED` : N2 et un second écran, N2b.
2. **Le statut de vérification d'une EXPLOITATION** (`Farm.verificationStatus`). Le contrat est `VerificationLevel | null` : c'est le constat **N3**, plus large que N2, qui demande une décision métier.

## 2. Fichiers et lignes examinés

**Backend (contrat de référence, non modifié) :**

- `backend/prisma/schema.prisma`
  - l. 93-103 : enums `VerificationLevel` et `VerificationStatus` ;
  - l. 403 et 439 : `model Farm`, champ `verificationStatus` ;
  - l. 706-715 : `model Verification`.
- `backend/prisma/migrations/20260918000000_init/migration.sql`
  - l. 17 : `CREATE TYPE "VerificationStatus"` ;
  - l. 284 : colonne `verification_status "VerificationLevel"`.
- `backend/src/shared/http/response.js`
  - l. 16-23 : `success` ;
  - `paginated` (bloc suivant `success`).
- `backend/src/modules/verification/verification.controller.js`, l. 9-13.
- `backend/src/modules/verification/verification.service.js`
  - l. 106-147 : `listMine` ;
  - l. 152-176 : `listForReview` ;
  - l. 190-262 : `review`.
- `backend/src/modules/verification/verification.schema.js`, l. 6, 8, 23.
- `backend/src/modules/admin/admin.operations.service.js`, l. 41 et 45.
- `backend/src/modules/admin/admin.service.js`, l. 450-465 (export CSV).
- `backend/src/modules/public/public.service.js`, l. 150-157, 345, 385-386.

**Web :**

- `apps/web/src/pages/admin/Dashboard.tsx`, l. 95-102, 135-150, 163-178 (état `HEAD` = N1).
- `apps/web/src/pages/admin/Verifications.tsx` (R1).
- `apps/web/src/lib/decision-verification.ts` (R1).
- `apps/web/src/services/types.ts`
  - l. 14-22 : `ApiMeta` ;
  - l. 55-59 : `ApiEnvelope` ;
  - l. 271 et 564 : `verificationStatus` ;
  - l. 1370-1392 : `Verification` ;
  - l. 2002-2012 : `VerificationMineResult` et `VerificationQueue`.
- `apps/web/src/services/http.ts`, l. 144-161 : `RequestResult`, `request`, `api.get`.
- `apps/web/src/services/endpoints.ts`, l. 157 et 501-513.
- `apps/web/src/components/pages/AdminShared.tsx`, l. 15-24 (`StatusChip`).
- `apps/web/src/pages/farmer/Verification.tsx`, l. 21-57.
- `apps/web/src/pages/organization/Verification.tsx`, l. 108-110.
- `apps/web/src/pages/app/Verification.tsx`, l. 30.
- `apps/web/src/pages/admin/Farms.tsx`, l. 26.
- `apps/web/src/pages/app/FarmDetail.tsx`, l. 53.
- `apps/web/src/pages/farmer/Farms/Detail.tsx`, l. 55.
- `apps/web/src/pages/farmer/index.tsx`, l. 152, 160, 287.
- `apps/web/tsconfig.json`, l. 8 et 22.

**Mobile :**

- `apps/Mobile/src/services/api/endpoints.ts`, l. 507-508.
- `apps/Mobile/src/services/api/http.ts`, l. 144-156.
- `apps/Mobile/src/services/api/types.ts`, l. 275, 568, 1376-1377.
- `apps/Mobile/src/app/admin/verifications.tsx` (R1).
- `apps/Mobile/src/app/farmer/verification.tsx`, l. 44.
- `apps/Mobile/src/app/organization/verification.tsx`, l. 46.
- `apps/Mobile/src/app/verification.tsx`, l. 53.
- `apps/Mobile/src/app/farmer/(tabs)/index.tsx`, l. 73 et 92.
- `apps/Mobile/src/app/farmer/farms/[id].tsx`, l. 71.
- `apps/Mobile/src/app/producteurs/[slug].tsx`, l. 32.
- `apps/Mobile/src/app/public-site/farmers.tsx`, l. 38.
- `apps/Mobile/src/app/public-site/producteurs/[slug].tsx`, l. 33.
- `apps/Mobile/src/app/public-site/producteurs/index.tsx`, l. 38.

**Tests :**

- `apps/web/tests/admin-verifications.test.tsx`
- `apps/web/tests/admin-dashboard-verifications.test.tsx`
- `apps/Mobile/tests/decision-verification.test.mts`
- `backend/tests/adminOperations.test.mjs`
- `backend/tests/e2e/fixtures/surface-anonyme.json`, l. 38

## 3. Extraits de code utiles

**Tableau de bord admin Web, `HEAD` (N2 et N3) :**

```tsx
// apps/web/src/pages/admin/Dashboard.tsx
144          f.verificationStatus === 'VERIFIED'            // marqueurs de carte (exploitations) → N3
169      statusLabel: v.status === 'VERIFIED' ? t('common.verified') : v.status === 'REJECTED' ? t('ui.rejete') : t('ui.enAttente'),
170      tone: v.status === 'VERIFIED' ? 'green' : v.status === 'REJECTED' ? 'red' : 'amber',
173      rightCode: v.status === 'VERIFIED' ? 'OK' : t('ui.trackCodeReview'),
```

**Écran producteur Web (N2b) :**

```tsx
// apps/web/src/pages/farmer/Verification.tsx:55 (données : verificationApi.mine → toutes les demandes de l'organisation)
<Chip label={request.status} tone={request.status === 'VERIFIED' ? 'success' : request.status === 'REJECTED' ? 'error' : 'warning'} size="sm" />
```

**Équivalents Mobile, déjà conformes :**

```tsx
// apps/Mobile/src/app/farmer/verification.tsx:44
tone={verification.status === 'APPROVED' ? 'success' : 'neutral'}
// apps/Mobile/src/app/organization/verification.tsx:46 et apps/Mobile/src/app/verification.tsx:53
tone={verification.status === 'APPROVED' ? 'success' : verification.status === 'REJECTED' ? 'error' : 'neutral'}
```

**Type client Web et appel :**

```ts
// apps/web/src/services/types.ts:2007
export interface VerificationQueue { items: Verification[]; total: number; page: number; limit: number; }
// apps/web/src/services/endpoints.ts:510-511
adminQueue: (params: { status?: string; level?: string; page?: number; limit?: number } = {}) =>
  api.get<VerificationQueue>('/admin/verifications', { params: cleanQuery(params) }),
```

**Appel Mobile équivalent, déjà conforme :**

```ts
// apps/Mobile/src/services/api/endpoints.ts:507-508
adminQueue: (params: { status?: string; limit?: number } = {}) =>
  api.get<Verification[]>('/admin/verifications', { params: cleanQuery(params) }),
```

**Client HTTP générique, identique sur Web et Mobile :**

```ts
// apps/web/src/services/http.ts:144-157 (Mobile : http.ts:144-156, même code)
export interface RequestResult<T> { data: T; meta?: ApiMeta; message?: string; }
... return { data: body.data, meta: body.meta, message: body.message };
```

## 4. Preuves du contrat Backend réel

1. **[CONFIRMÉ] Statut d'une demande.**
   - `schema.prisma:99-103` : `enum VerificationStatus { PENDING APPROVED REJECTED }` ;
   - migration `init:17` : `CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED')`.
   - La base **ne peut pas** stocker `VERIFIED` pour une demande.
2. **[CONFIRMÉ] Niveau d'une demande.**
   - `schema.prisma:93-97` : `enum VerificationLevel { PHONE_VERIFIED PROFILE_VERIFIED ORGANIZATION_VERIFIED }` ;
   - `verification.schema.js:8` accepte ces trois niveaux à la création.
3. **[CONFIRMÉ] Statut d'une exploitation.**
   - `schema.prisma:439`, dans `model Farm` : `verificationStatus VerificationLevel?` ;
   - migration `init:284` : `"verification_status" "VerificationLevel"`.
   - Les valeurs possibles sont `null`, `PHONE_VERIFIED`, `PROFILE_VERIFIED` et `ORGANIZATION_VERIFIED`. **Jamais `VERIFIED`.**
4. **[CONFIRMÉ] `GET /admin/verifications`.**
   - `verification.controller.js:11-13` : `return paginated(res, items, { page, limit, total })` ;
   - `response.js` : `paginated` appelle `success(res, data, { meta: { page, limit, total, totalPages } })`, et `success` écrit `body.data = data` et `body.meta = meta`.
   - Réponse : `{ success, data: Verification[], meta: { page, limit, total, totalPages } }`.
   - Filtre par défaut `status: 'PENDING'` (`verification.service.js:156`).
5. **[CONFIRMÉ] Statuts produits par une décision.**
   - `admin.operations.service.js:45` traduit `approve` en `'APPROVED'` et `reject` en `'REJECTED'` ;
   - `suspend` est refusé (l. 41) ;
   - `verification.service.js:211-214` écrit `status` avec ces deux valeurs.
6. **[CONFIRMÉ] Répercussion sur l'exploitation.** `verification.service.js:222-230` : lorsqu'une demande `FARM` est `APPROVED`, le service écrit `farm.verificationStatus = verification.level` (donc par exemple `PROFILE_VERIFIED`), ainsi que `verifiedAt` et `verifiedBy`.
7. **[CONFIRMÉ] Aucun littéral `'VERIFIED'` produit par le backend.** `grep -rnE "['\"]VERIFIED['\"]" backend/src --include=*.js` (hors tests) ne renvoie aucune ligne. Les occurrences `VERIFIED` de `schema.prisma` (l. 1460, 1751, 3431) appartiennent à d'autres enums, sans rapport avec ce sujet :
   - `CertificationStatus` ;
   - `DueDiligenceStatus` ;
   - `AcademicAffiliationStatus`.
8. **[CONFIRMÉ] Formes publiques.** `public.service.js:153-157` expose `verification.status = farm.verificationStatus ?? 'UNVERIFIED'` et un libellé « Vérifié par AGRIKONNECT » dès que `verificationStatus` est non nul. Les lignes 345 et 386 donnent la même règle : `verified: Boolean(farm.verificationStatus)`.
9. **[CONFIRMÉ] `GET /verifications/me`.** `verification.controller.js:9` utilise `success(res, { items, criteria })`. `VerificationMineResult { items, criteria }` est donc **correct** et ne doit pas être confondu avec `VerificationQueue`.

## 5. Analyse fonctionnelle de N2 (statut de demande)

### N2 — carte « File de vérification en cours », `Dashboard.tsx:169, 170, 173` — **[CONFIRMÉ]**

| | Comportement |
|---|---|
| **Actuel** | `v.status === 'VERIFIED'` n'est jamais vrai. Une demande `APPROVED` serait affichée « En attente », en ambre, avec le code « review ». |
| **Attendu** | `APPROVED` s'affiche comme vérifiée (vert, « OK ») ; `REJECTED` en rouge ; `PENDING` en ambre. |
| **Défaut exact** | Le statut de demande est comparé à une valeur hors contrat. |
| **Impact réel aujourd'hui** | **Nul et invisible.** La carte appelle `adminQueue({ limit: 4 })` sans `status`, et le backend filtre alors sur `PENDING` (`verification.service.js:156`). Elle ne reçoit donc que des demandes PENDING, pour lesquelles le résultat affiché est correct. Après une décision, l'invalidation R1 relit la file, et la demande traitée disparaît. |
| **Nature** | Défaut **latent** : il deviendrait visible dès qu'un statut non PENDING serait demandé, ou si le défaut serveur changeait. |

**Pas de confusion avec le niveau.** La carte affiche le niveau séparément (`leftCode: v.level || 'N1'`, l. 174) : le statut et le niveau ne se mélangent pas. Le seul défaut est la valeur de comparaison du statut.

### N2b — `apps/web/src/pages/farmer/Verification.tsx:55` — **[CONFIRMÉ]**

Ce second écran présente la même convention erronée. Il est **hors du périmètre annoncé de N2**, et il est signalé ici en application du point 3.7 de la demande.

| | Comportement |
|---|---|
| **Actuel** | Le producteur voit **toutes** ses demandes (`listMine`, sans filtre de statut). Une demande `APPROVED` a une puce **ambre** (`warning`), le même ton qu'une demande en attente ; le texte affiché reste « APPROVED ». |
| **Attendu** | `APPROVED` s'affiche en `success`, comme sur Mobile (`farmer/verification.tsx:44`) et sur `organization/Verification.tsx:108` (Web). |
| **Impact réel** | **Visible aujourd'hui** pour tout producteur ayant une demande approuvée : le signal visuel est trompeur, même si le texte est juste. C'est aussi un écart de parité Web/Mobile. |

**Écrans déjà conformes, sans action nécessaire :**

- `admin/Verifications.tsx` (Web, R1) passe par `StatusChip`, qui traite `APPROVED`.
- `admin/verifications.tsx` (Mobile, R1) utilise `TON_STATUT` avec `APPROVED`.
- `app/Verification.tsx` (Web) passe par `StatusChip`.
- `organization/Verification.tsx` (Web) compare à `APPROVED`.
- `farmer/verification.tsx`, `organization/verification.tsx` et `verification.tsx` (Mobile) comparent à `APPROVED`.
- `AdminShared.tsx:18` (`StatusChip`) accepte `VERIFIED` **et** `APPROVED`. C'est une puce générique partagée par d'autres entités, par exemple les certifications, dont l'enum contient bien `VERIFIED`. **Il ne faut pas y toucher.**
- `ProvenanceTag.tsx:7` utilise `VERIFIED` comme type de provenance de donnée. C'est une autre notion, sans rapport.

### N3 — statut de vérification d'une EXPLOITATION comparé à `'VERIFIED'` — **[CONFIRMÉ]**, **[DÉCISION]** requise

`Farm.verificationStatus` vaut `null` ou un **niveau** (§4.3, §4.6), jamais `'VERIFIED'`. Toutes les comparaisons suivantes sont donc **toujours fausses** :

| Plateforme | Emplacement | Effet visible aujourd'hui |
|---|---|---|
| Web | `admin/Dashboard.tsx:144` | Les marqueurs de carte d'une exploitation vérifiée sont bleus (repli), jamais verts. |
| Web | `admin/Farms.tsx:26` | La puce d'une exploitation vérifiée est en `warning`. |
| Web | `app/FarmDetail.tsx:53` | La puce est en `warning`. |
| Web | `farmer/Farms/Detail.tsx:55` | La puce est en `warning`. |
| Web | `farmer/index.tsx:152` | Le ton de la liste reste ambre. |
| Web | `farmer/index.tsx:160` → l. 287 | Le compteur **« Exploitations vérifiées » reste toujours à 0**. |
| Mobile | `farmer/(tabs)/index.tsx:73` | Le compteur `fermesVerifiees` reste **toujours à 0**. |
| Mobile | `farmer/(tabs)/index.tsx:92` | Le ton reste ambre. |
| Mobile | `farmer/farms/[id].tsx:71` | La puce est en `warning`. |
| Mobile | `public-site/farmers.tsx:38` | La puce publique est `neutral`. |
| Mobile | `public-site/producteurs/index.tsx:38` | La puce publique est `neutral`. |
| Mobile | `public-site/producteurs/[slug].tsx:33` et `producteurs/[slug].tsx:32` | La puce est `neutral`. `verification.status` vaut un niveau ou `'UNVERIFIED'`. |

**Ampleur.** N3 dépasse le tableau de bord. Il touche des compteurs producteurs sur Web **et** Mobile, ainsi que des pages publiques Mobile (dont certaines relèvent du périmètre public V1).

**[DÉCISION] Définition d'une « exploitation vérifiée ».** Il faut trancher entre deux règles :

- **(a)** `verificationStatus` non nul (et différent de `'UNVERIFIED'` pour la forme publique). C'est **la règle déjà appliquée par le backend public** (`public.service.js:155, 345, 386` : `Boolean(farm.verificationStatus)` donne « Vérifié par AGRIKONNECT »).
- **(b)** Seuls certains niveaux comptent, par exemple `PROFILE_VERIFIED` et `ORGANIZATION_VERIFIED`, en excluant `PHONE_VERIFIED`.

**[HYPOTHÈSE]** La règle (a) est la plus cohérente, car c'est déjà ce que le backend affiche au public. Ce rapport ne tranche pas.

## 6. Analyse technique du type `VerificationQueue`

| Point | Constat |
|---|---|
| Définition | `types.ts:2007` : `{ items: Verification[]; total; page; limit }`. **[CONFIRMÉ] Ne correspond pas** au contrat (§4.4) : `data` est un tableau, et la pagination est dans `meta`, pas dans `data`. |
| `adminQueue` (Web) | `endpoints.ts:511` : `api.get<VerificationQueue>(…)`. `r.data` est donc typé `{ items, … }` alors qu'il vaut un tableau à l'exécution. |
| Type générique HTTP | `RequestResult<T> { data: T; meta?: ApiMeta }` (`http.ts:144-148`) et `ApiMeta { page?, limit?, total?, totalPages?, … }` (`types.ts:14-22`). **[CONFIRMÉ] Correct**, identique sur Web et Mobile. **Il n'y a rien à corriger ici.** |
| Usages de `VerificationQueue` | `git grep` sur `apps/*/src/*` et `apps/*/tests/*` ne donne que deux occurrences : l'import (`endpoints.ts:157`) et l'appel (`endpoints.ts:511`). **Aucun composant ne nomme ce type.** |
| Consommateurs attendant `.items` | **Aucun depuis `a057385` et `3b82324`.** `Verifications.tsx` et `Dashboard.tsx` passent tous deux par `lireFileVerifications(r.data)`, dont le paramètre est `unknown`. `git grep "data?.items\|data.items"` sur ces deux fichiers ne trouve que des commentaires. |
| Mobile | Aucun type `VerificationQueue`. `adminQueue` est déjà typé `api.get<Verification[]>` (`endpoints.ts:508`). **[CONFIRMÉ] Le Mobile est conforme.** |
| Impact à l'exécution | **Nul aujourd'hui.** |
| Risque | Ce type **invite** l'erreur : un futur `r.data.items` compilerait sans erreur et renverrait `undefined`. C'est exactement l'origine de D-R1-3 et de N1, que TypeScript n'a pas pu détecter. |
| Autres types `…List` | Le Web compte d'autres interfaces `{ items, … }` (`SoilAssessmentList`, `AlertList`, etc., `types.ts:343-2489`). **[HYPOTHÈSE] Non vérifiées** contre leurs contrôleurs : certaines routes renvoient réellement `{ items }` via `success()`, comme `listMine`. Elles sortent de ce cadrage et ne doivent pas être alignées par analogie sans vérification route par route. |

**Où corriger.** La correction relève **uniquement** de la déclaration de `adminQueue` et du type `VerificationQueue`, pas du type générique HTTP ni du backend.

**Modèle recommandé, aligné sur le Mobile :**

```ts
// apps/web/src/services/endpoints.ts
adminQueue: (params: { status?: string; level?: string; page?: number; limit?: number } = {}) =>
  api.get<Verification[]>('/admin/verifications', { params: cleanQuery(params) }),
// la pagination se lit dans `result.meta` (ApiMeta), déjà typé
```

Il faut aussi **supprimer** `VerificationQueue` (`types.ts:2007-2012`) et son import (`endpoints.ts:157`), puisqu'il n'a pas d'autre usage. Si l'on préfère une suppression progressive, une variante consiste à le marquer `@deprecated` en alias de `Verification[]`. La suppression reste préférable, car c'est elle qui donne la garde de compilation.

**Conséquence sur les consommateurs. [HYPOTHÈSE — à confirmer par `tsc` lors de l'implémentation]**

- `Dashboard.tsx` et `Verifications.tsx` compilent sans changement, puisque `lireFileVerifications` accepte `unknown`.
- Les tests simulent `adminQueue` avec `as never`, donc sans impact de type.
- Toute réintroduction de `r.data.items` dans `src/` produirait l'erreur `Property 'items' does not exist on type 'Verification[]'`.

## 7. Usages et impacts Web / Mobile

| Sujet | Web | Mobile | Parité |
|---|---|---|---|
| Lecture de la file `data` | conforme (R1 + N1) | conforme (`api.get<Verification[]>` + `lireFileVerifications`) | ✔ |
| Type de la file | **incorrect** (`VerificationQueue`) | conforme | ✘, à aligner sur le Mobile |
| Statut de demande, admin | page conforme ; carte du tableau de bord **N2 latent** | conforme | ✘ (latent) |
| Statut de demande, producteur | **N2b visible** (`farmer/Verification.tsx:55`) | conforme | ✘ |
| Statut d'exploitation (`VERIFIED`) | **N3** sur 6 emplacements | **N3** sur 7 emplacements | ✔ dans l'erreur : les deux plateformes sont fausses de la même façon |

## 8. Risques et dépendances

| Correction | Risque | Dépendances / précautions |
|---|---|---|
| N2 (3 comparaisons) | **Très faible.** Le rendu PENDING ne change pas. | Aucune. Fichier déjà modifié par N1 ; les tests N1 restent valides. |
| N2b (1 comparaison) | **Très faible.** Seul le ton de la puce change. | Écran producteur Web (périmètre FARMER). |
| `VerificationQueue` | **Faible.** La modification est purement de compilation, sans changement à l'exécution. | `tsc` doit rester à 0 ; aucun autre usage du type (§6). Le dossier `tests/` n'est **pas** compilé par `npx tsc --noEmit` (`tsconfig.json:22` : `"include": ["src", "vite.config.ts"]`) : la garde de type couvre donc `src/` seulement. |
| N3 | **Moyen.** Change des compteurs et des tons sur 13 emplacements, dont des pages publiques Mobile et des tableaux de bord producteurs. | **Bloqué par la [DÉCISION] du §5 (règle a ou b).** Exige un helper partagé byte-identique Web/Mobile, sur le modèle de `decision-verification.ts`, pour éviter 13 réécritures divergentes. Touche des fichiers hors du périmètre R1/N1. |
| Tous | Mélanger la correction du statut de demande (N2/N2b) et celle du statut d'exploitation (N3) dans un même commit. | **Lots distincts recommandés.** |

**Hors périmètre.** Ce cadrage ne remet en cause ni les permissions, ni les routes, ni le backend, ni RK1-RK3, ni R2-R13.

## 9. Corrections minimales recommandées (NON appliquées)

1. **Lot A — N2 + N2b, statut de demande.** Remplacer `'VERIFIED'` par `'APPROVED'` :
   - `Dashboard.tsx:169, 170, 173` ;
   - `farmer/Verification.tsx:55`.

   Variante plus robuste : exposer dans `decision-verification.ts` un `TON_STATUT_DEMANDE` partagé, déjà présent en local dans l'écran Mobile R1. Cette variante modifie le module byte-identique sur les **deux** plateformes et alourdit le lot. Le remplacement littéral est **la correction minimale**.
2. **Lot B — `VerificationQueue`.**
   - `endpoints.ts:511` : `api.get<Verification[]>` ;
   - supprimer l'interface (`types.ts:2007-2012`) ;
   - supprimer l'import (`endpoints.ts:157`).

   Ni le backend ni le type générique ne changent.
3. **Lot C — N3, après [DÉCISION].** Ajouter un helper partagé `exploitationVerifiee(statut)`, par exemple `statut != null && statut !== 'UNVERIFIED'` pour la règle (a), puis l'appliquer aux 13 emplacements du §5. Ce lot est à cadrer séparément : il touche des écrans producteurs et publics.

## 10. Fichiers concernés par une future correction

| Lot | Fichiers |
|---|---|
| A | `apps/web/src/pages/admin/Dashboard.tsx` ; `apps/web/src/pages/farmer/Verification.tsx` ; tests : `apps/web/tests/admin-dashboard-verifications.test.tsx` (extension) et un nouveau test d'écran producteur, par exemple `apps/web/tests/farmer-verification.test.tsx` |
| B | `apps/web/src/services/endpoints.ts` ; `apps/web/src/services/types.ts` ; test : extension de `apps/Mobile/tests/decision-verification.test.mts` (analyse de source du type Web) **ou** nouveau test Web d'analyse de source |
| C | Web : `admin/Dashboard.tsx`, `admin/Farms.tsx`, `app/FarmDetail.tsx`, `farmer/Farms/Detail.tsx`, `farmer/index.tsx` ; Mobile : `farmer/(tabs)/index.tsx`, `farmer/farms/[id].tsx`, `producteurs/[slug].tsx`, `public-site/farmers.tsx`, `public-site/producteurs/index.tsx`, `public-site/producteurs/[slug].tsx` ; plus un helper partagé Web/Mobile (2 fichiers) et les tests associés |

**À ne pas toucher :**

- `AdminShared.tsx` (`StatusChip` générique) ;
- `ProvenanceTag.tsx` ;
- `VerificationMineResult` ;
- `RequestResult` et `ApiMeta` ;
- tout le backend.

## 11. Tests et commandes de validation proposés

Ces commandes n'ont **pas été exécutées** pendant ce cadrage : `vite build` écrit `dist/`, et les tests peuvent produire des artefacts.

**Stratégie ciblée :**

| Exigence | Test proposé |
|---|---|
| Lecture du tableau `data` + `meta` | existant : `admin-verifications.test.tsx` T1 (total lu dans `meta.total`) et `admin-dashboard-verifications.test.tsx` |
| Non-régression de `Verifications.tsx` | existant : 9 tests (T1-T7) |
| Statuts PENDING, APPROVED et REJECTED dans la carte | **nouveau** : simuler `adminQueue` avec les 3 statuts et vérifier libellé, ton et `rightCode` (APPROVED → « OK » et le libellé `common.verified`). Par mutation, il doit échouer si `'VERIFIED'` revient. |
| Pas de confusion statut / niveau | **nouveau** : demande `status: 'PENDING'`, `level: 'PROFILE_VERIFIED'` → affichée « En attente » ; demande `APPROVED` + `PHONE_VERIFIED` → « OK ». |
| N2b | **nouveau** : écran producteur avec `mine` simulé `{ items: [APPROVED, REJECTED, PENDING], criteria: [] }` → tons `success`, `error`, `warning`. |
| Parité Web / Mobile | **extension** de `decision-verification.test.mts` : analyse de source garantissant que les écrans de vérification Web et Mobile ne comparent plus un statut de **demande** à `'VERIFIED'` (liste explicite de fichiers, et non un grep global, puisque `StatusChip` et les certifications l'emploient légitimement). |
| Retour de `data.items` | existant : tests N1 et T1, avec mutation déjà prouvée. |
| Garde TypeScript (lot B) | `npx tsc --noEmit` doit rester à 0 ; plus un test d'analyse de source vérifiant que `endpoints.ts` déclare `api.get<Verification[]>('/admin/verifications'` et que `VerificationQueue` n'existe plus. Une preuve ponctuelle consiste à introduire temporairement `r.data.items` dans `src/` : `tsc` doit sortir avec un code ≠ 0. |

**Commandes à exécuter lors d'une implémentation autorisée :**

```bash
# Web
cd apps/web
npx vitest run tests/admin-dashboard-verifications.test.tsx tests/admin-verifications.test.tsx
npx vitest run
npx tsc --noEmit
npx vite build            # écrit dist/ : à exécuter seulement dans le lot autorisé

# Mobile (lot C, ou si le test de parité est étendu)
cd ../Mobile
node --test --experimental-strip-types tests/*.test.mts
npx tsc --noEmit
npx expo-doctor

# Contrôles de périmètre
git diff --name-only
git diff --name-only -- backend supabase      # attendu : vide
git grep -nE "status === 'VERIFIED'" -- 'apps/web/src/pages/admin/Dashboard.tsx' 'apps/web/src/pages/farmer/Verification.tsx'   # attendu après lot A : vide
git grep -n "VerificationQueue" -- 'apps/*/src/*'                                                                                  # attendu après lot B : vide
```

## 12. Conclusion

**Défauts confirmés**

| Id | Défaut | Visibilité | Gravité |
|---|---|---|---|
| **N2** | `Dashboard.tsx:169/170/173` compare un statut de demande à `'VERIFIED'`, valeur hors contrat (`PENDING/APPROVED/REJECTED`). | **Latent, invisible aujourd'hui** : la carte ne reçoit que des PENDING. | Faible |
| **N2b** | `farmer/Verification.tsx:55` présente le même défaut. Une demande APPROVED s'affiche en ambre côté producteur Web, alors que le Mobile est conforme. | **Visible** | Faible à moyenne (signal trompeur, parité) |
| **VerificationQueue** | Le type client Web ne correspond pas au contrat `paginated()`. Le Mobile est déjà conforme, et le type générique HTTP est correct. | Aucun effet à l'exécution ; c'est un **piège de typage** à l'origine probable de D-R1-3 et de N1. | Faible ; prévention |
| **N3** | `Farm.verificationStatus` (un niveau ou `null`) est comparé à `'VERIFIED'` sur 13 emplacements Web et Mobile. | **Visible** : compteurs « exploitations vérifiées » toujours à 0, puces et marqueurs jamais au vert. | Moyenne, la plus importante des quatre |

**Hypothèses (non vérifiées par exécution)**

- La recompilation après le lot B ne devrait toucher aucun consommateur : seuls deux sites d'usage, tous deux en `unknown`.
- La règle « exploitation vérifiée = niveau non nul » est la plus cohérente avec le backend public.
- Les autres types `…List` du Web n'ont pas été contrôlés.

**Décisions métier nécessaires**

1. **Définition d'une « exploitation vérifiée » (N3)** : tout niveau non nul (règle a, celle du backend public) ou seulement certains niveaux (règle b).
2. **Découpage en lots et ordre d'autorisation.** Recommandation :
   - lot A (N2 + N2b) et lot B (type), petits et sans risque, éventuellement ensemble ;
   - lot C (N3) à part, après la décision 1.
3. **Rattachement de N2b et N3 à la Phase 2.** Faut-il les traiter en Phase 2 ou les inscrire comme réserves ? N2b et N3 touchent des écrans producteurs et publics, hors du périmètre admin initial.

**Rappels**

- N1 est corrigé localement (`3b82324`).
- **CA7 reste obligatoire.**
- R1 n'est pas définitivement clôturé, et la Phase 2 V1 n'est pas validée.
- RK1-RK3 et R2-R13 restent ouvertes.
- Aucune correction n'a été appliquée pendant ce cadrage.
