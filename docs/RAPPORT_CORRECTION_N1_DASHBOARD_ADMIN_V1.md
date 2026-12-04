# RAPPORT — CORRECTION N1 : TABLEAU DE BORD ADMIN WEB (Phase 2 V1)

- **Date :** 2026-12-03
- **Branche :** `main` (locale)
- **Commit N1 :** `3b823241e6f614c08324a90db282c5d8da4a4c5f`, local, **non poussé**
- **Parent :** `a057385` (levée R1), intact
- **Référence :** constat N1 du rapport `docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md` §10

---

## 1. Cause exacte du défaut

`apps/web/src/pages/admin/Dashboard.tsx` (ligne 97 avant correction) alimente la carte « File de vérification en cours » avec :

```ts
queryFn: () => verificationApi.adminQueue({ limit: 4 }).then((r) => r.data?.items ?? []),
```

Or `GET /admin/verifications` répond via `paginated()` (`backend/src/shared/http/response.js`) : le **tableau** est `data` lui-même, et la pagination est dans `meta`. `r.data.items` vaut donc toujours `undefined`, la requête renvoie `[]`, et la carte affiche en permanence « aucune demande de vérification en attente », même quand des demandes PENDING existent.

C'est le même défaut que celui corrigé dans `Verifications.tsx` par D-R1-3.

**Pourquoi TypeScript ne l'a pas signalé.** Le type client `VerificationQueue` décrit encore une forme `{ items }`. Ce type n'a volontairement pas été modifié : voir §11.

## 2. Correction appliquée

La carte réutilise le helper **existant et déjà testé** `lireFileVerifications` du module partagé `src/lib/decision-verification.ts` (levée R1). La lecture est donc strictement la même que sur la page `Verifications.tsx`.

```ts
queryFn: () => verificationApi.adminQueue({ limit: 4 }).then((r) => lireFileVerifications<Verification>(r.data)),
```

**Ce qui ne change pas :**

- le contrat API ;
- les paramètres de la requête (`{ limit: 4 }` ; sans `status`, le backend filtre sur PENDING) ;
- la clé React Query `['admin','horizon','verifications']`, qui reste invalidée après une décision (R1, `CLES_A_INVALIDER`) ;
- tout le reste du tableau de bord.

Aucune logique n'est dupliquée.

## 3. Fichiers modifiés (commit `3b82324`)

| Fichier | Nature | Lignes |
|---|---|---|
| `apps/web/src/pages/admin/Dashboard.tsx` | 1 import, 1 type importé, lecture corrigée + commentaire | +5 / −2 |
| `apps/web/tests/admin-dashboard-verifications.test.tsx` | nouveau test de régression N1 | +86 |

Total : `2 files changed, 91 insertions(+), 2 deletions(-)`.

- Aucun fichier supplémentaire n'a été nécessaire.
- Le module `decision-verification.ts` est **réutilisé sans modification**.
- Ce rapport est hors commit de code ; il est présent dans le dépôt, non suivi.

## 4. Test de régression

**Fichier.** `apps/web/tests/admin-dashboard-verifications.test.tsx`

**Mise en place.** Le test rend le **vrai** composant `AdminDashboard` : `QueryClientProvider`, `MemoryRouter`, et une session authentifiée. Il simule uniquement la couche `@/services/endpoints` :

- `adminApi.dashboard` ;
- `referenceApi.countries` ;
- `farmApi.list` ;
- `verificationApi.adminQueue`.

Il neutralise aussi le temps réel, comme les tests existants.

| Test | Réponse simulée de `adminQueue` | Attendu |
|---|---|---|
| 1. affiche les demandes lues dans `data` | `{ data: [2 demandes], meta: {…, total: 2} }`, la forme EXACTE de `paginated()` | les pistes `FARM-ABCDE` et `FARM-FGHIJ` sont affichées ; appel `{ limit: 4 }` |
| 2. réponse sans tableau dans `data` | `{ data: { items: [1 demande] } }`, l'ancienne forme supposée | message vide `ui.aucuneDemandeDeVerificationEnAttente`, aucune piste inventée |

**Preuve de détection (mutation).**

- **Mutation.** La lecture `r.data?.items ?? []` a été réintroduite temporairement dans `Dashboard.tsx`.
- **Effet.** `npx vitest run tests/admin-dashboard-verifications.test.tsx` → **code de sortie 1** :

  ```
  × affiche les demandes lues dans `data` (tableau) ; échoue si la carte relit `data.items`
  × réponse sans tableau dans `data` : carte vide, sans erreur
  Tests  2 failed (2)
  ```

- **Restauration.** Le fichier a ensuite été restauré à l'identique, avec un SHA-256 identique avant et après la mutation : `07b24b49ee9733befeb1ab48185196d05b8611a12341b554784ed69dd27519d1`.

Un retour de `data.items` fait donc échouer **les deux** tests.

## 5. Résultats des tests Web

Commandes exécutées dans `apps/web`, le 2026-12-03.

| Commande | Code de sortie | Résultat |
|---|---|---|
| `npx vitest run tests/admin-dashboard-verifications.test.tsx` | 0 | `Test Files 1 passed (1)` · `Tests 2 passed (2)` |
| `npx vitest run tests/admin-verifications.test.tsx` (non-régression de la page Vérifications) | 0 | `Test Files 1 passed (1)` · `Tests 9 passed (9)` |
| `npx vitest run` (suite complète) | 0 | `Test Files 12 passed (12)` · `Tests 91 passed (91)` · 0 échec (89 avant N1, plus 2) |

**Avertissements non bloquants (préexistants) :**

- Vite signale `__dirname` dans `vitest.config.ts`, non supporté par `configLoader: 'native'` ;
- Node signale `ExperimentalWarning: localStorage is not available`.

**Comportement de `Verifications.tsx` inchangé.**

- Le fichier n'est pas modifié : SHA-256 `8198dd67b31bcb94b4a3b5684960df7c5142a650bf7e9801deaa87c51eabb643`, identique à celui du commit `a057385`.
- Ses 9 tests passent.

## 6. Résultat TypeScript

`npx tsc --noEmit` → **code de sortie 0**, aucune ligne de sortie, aucune erreur.

## 7. Résultat du build

`npx vite build` → **code de sortie 0** : `✓ built in 7.70s`.

Seul avertissement, préexistant et identique à celui de R1 : `(!) Some chunks are larger than 350 kB after minification`.

## 8. Diff complet

Sortie brute de `git show 3b82324`, ajoutée par script et non retranscrite :

```diff
commit 3b823241e6f614c08324a90db282c5d8da4a4c5f
Author: doroosee45 <doroosee45@gmail.com>
Date:   Thu Dec 3 18:02:25 2026 +0100

    fix(v1): N1 — carte « file de vérification » du tableau de bord Web admin
    
    `GET /admin/verifications` renvoie le tableau directement dans `data`
    (`paginated()`). La carte lisait `r.data?.items ?? []` et restait toujours
    vide. Elle réutilise désormais `lireFileVerifications` (module partagé de
    la levée R1), sans nouveau contrat API ni modification backend.
    
    Test de régression : tests/admin-dashboard-verifications.test.tsx (rendu
    réel du tableau de bord) ; la réintroduction de `data.items` fait échouer
    les 2 tests.
    
    Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
---
 apps/web/src/pages/admin/Dashboard.tsx             |  7 +-
 .../tests/admin-dashboard-verifications.test.tsx   | 86 ++++++++++++++++++++++
 2 files changed, 91 insertions(+), 2 deletions(-)

diff --git a/apps/web/src/pages/admin/Dashboard.tsx b/apps/web/src/pages/admin/Dashboard.tsx
index 56252f8..3ca718b 100644
--- a/apps/web/src/pages/admin/Dashboard.tsx
+++ b/apps/web/src/pages/admin/Dashboard.tsx
@@ -19,8 +19,9 @@ import type {
   HorizonTrackItem,
 } from '@/design-system';
 import { useI18n, tr } from '@/i18n';
+import { lireFileVerifications } from '@/lib/decision-verification';
 import { formatNumber } from '@/lib/format';
-import { adminApi, farmApi, queryKeys, referenceApi, verificationApi } from '@/services';
+import { adminApi, farmApi, queryKeys, referenceApi, verificationApi, type Verification } from '@/services';
 import { useAuthStore } from '@/store/auth';
 
 type SignupPoint = { month: string; count: number };
@@ -94,7 +95,9 @@ export default function AdminDashboard() {
 
   const verificationsQuery = useQuery({
     queryKey: ['admin', 'horizon', 'verifications'],
-    queryFn: () => verificationApi.adminQueue({ limit: 4 }).then((r) => r.data?.items ?? []),
+    // N1 : `GET /admin/verifications` renvoie le tableau directement dans `data`
+    // (`paginated()`), jamais `data.items` — même lecture que la page Vérifications.
+    queryFn: () => verificationApi.adminQueue({ limit: 4 }).then((r) => lireFileVerifications<Verification>(r.data)),
     enabled: isAuthenticated,
     retry: false,
   });
diff --git a/apps/web/tests/admin-dashboard-verifications.test.tsx b/apps/web/tests/admin-dashboard-verifications.test.tsx
new file mode 100644
index 0000000..4f719f8
--- /dev/null
+++ b/apps/web/tests/admin-dashboard-verifications.test.tsx
@@ -0,0 +1,86 @@
+import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
+import { cleanup, render, screen } from '@testing-library/react';
+import { MemoryRouter } from 'react-router-dom';
+import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
+
+vi.mock('@/services/realtime', () => ({ realtime: { disconnect: vi.fn(), connect: vi.fn() } }));
+vi.mock('@/features/calls/realtime', () => ({ deconnecterTempsReel: vi.fn(), connecterTempsReel: vi.fn() }));
+vi.mock('@/services/endpoints', () => ({
+  authApi: {},
+  adminApi: { dashboard: vi.fn(), dashboardExport: vi.fn() },
+  referenceApi: { countries: vi.fn() },
+  farmApi: { list: vi.fn() },
+  verificationApi: { adminQueue: vi.fn() },
+}));
+
+import AdminDashboard from '@/pages/admin/Dashboard';
+import { tr } from '@/i18n';
+import { adminApi, farmApi, referenceApi, verificationApi } from '@/services/endpoints';
+import { useAuthStore } from '@/store/auth';
+
+/**
+ * N1 — carte « file de vérification » du tableau de bord Web admin.
+ * Contrat réel de `GET /admin/verifications` (`paginated()` du backend) :
+ * le TABLEAU est `data` lui-même, la pagination est dans `meta`. L'ancienne
+ * lecture `r.data?.items ?? []` donnait une carte toujours vide.
+ */
+const demande = (id: string) => ({
+  id,
+  subjectType: 'FARM',
+  subjectId: `farm_${id}`,
+  organizationId: `org_${id}`,
+  level: 'PROFILE_VERIFIED',
+  status: 'PENDING',
+  reason: null,
+  reviewedBy: null,
+  reviewedAt: null,
+  createdAt: '2026-12-01T10:00:00.000Z',
+  updatedAt: '2026-12-01T10:00:00.000Z',
+});
+
+const adminQueue = vi.mocked(verificationApi.adminQueue);
+
+function rendre() {
+  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
+  return render(
+    <QueryClientProvider client={client}>
+      <MemoryRouter>
+        <AdminDashboard />
+      </MemoryRouter>
+    </QueryClientProvider>,
+  );
+}
+
+beforeEach(() => {
+  vi.clearAllMocks();
+  useAuthStore.setState({ status: 'authenticated', permissions: ['admin.users', 'verifications.review'] });
+  vi.mocked(adminApi.dashboard).mockResolvedValue({ data: { pendingVerifications: 2 } } as never);
+  vi.mocked(referenceApi.countries).mockResolvedValue({ data: [] } as never);
+  vi.mocked(farmApi.list).mockResolvedValue({ data: [] } as never);
+});
+afterEach(() => cleanup());
+
+describe('N1 — tableau de bord Web admin : carte de la file de vérification', () => {
+  it('affiche les demandes lues dans `data` (tableau) ; échoue si la carte relit `data.items`', async () => {
+    adminQueue.mockResolvedValue({
+      data: [demande('abcde111'), demande('fghij222')],
+      meta: { page: 1, limit: 4, total: 2, totalPages: 1 },
+    } as never);
+    rendre();
+
+    // Code de piste = 4 premières lettres du type + 5 premiers caractères de l'id.
+    expect(await screen.findByText('FARM-ABCDE')).toBeInTheDocument();
+    expect(screen.getByText('FARM-FGHIJ')).toBeInTheDocument();
+    expect(adminQueue).toHaveBeenCalledWith({ limit: 4 });
+  });
+
+  it('réponse sans tableau dans `data` : carte vide, sans erreur', async () => {
+    adminQueue.mockResolvedValue({ data: { items: [demande('abcde111')] }, meta: { total: 1 } } as never);
+    rendre();
+
+    // La forme `{ items }` n'est pas le contrat : rien n'est inventé à partir d'elle.
+    expect(await screen.findByText(tr('ui.aucuneDemandeDeVerificationEnAttente'))).toBeInTheDocument();
+    expect(adminQueue).toHaveBeenCalledTimes(1);
+    expect(screen.queryByText('FARM-ABCDE')).toBeNull();
+  });
+});
```

## 9. Hash du nouveau commit local

```
3b823241e6f614c08324a90db282c5d8da4a4c5f
```

```
3b82324 fix(v1): N1 — carte « file de vérification » du tableau de bord Web admin
a057385 fix(v1): levée du bloquant R1 / VER-03 — décision sur les vérifications Web & Mobile
5dcd636 fix(v1): remédiation pré-production Web & Mobile (audit Phase 2 W-H1..WM-F9)
```

Commit **additif** : `HEAD~1` = `a057385632b99e6e1e100f783e07bfd4f4d54c95`, intact (ni amend, ni rebase, ni reset, ni revert).

## 10. État Git final

```
## main...origin/main [ahead 2]
?? docs/CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md
?? docs/RAPPORT_CORRECTION_N1_DASHBOARD_ADMIN_V1.md
?? docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md
?? gerenere.md
```

(`apps/Mobile/.metro-cache`, suivi depuis `e10e28c`, est exclu de l'affichage : il n'est pas touché.) `gerenere.md` : non suivi, hors commit, inchangé — SHA-256 `ead0fb5cdc97b92b469d5f1a8a2e3e6f32aa18a92e0aca4f6291925066d9bbcb`.

## 11. Périmètres interdits : non modifiés

```
$ git show --name-only --format= 3b82324 | grep -v '^apps/web/'
(aucun)
```

**Non modifiés :**

- backend ;
- routes et contrats API ;
- permissions et rôles ;
- migrations et Supabase ;
- application Mobile ;
- ACADEMIA, Marketplace ;
- MapPage ;
- EAS ;
- temps réel.

**Non traités :** RK1 à RK3 et R2 à R13.

**Constats relevés mais volontairement NON corrigés** (« ne pas profiter de cette correction pour effectuer d'autres améliorations ») :

- **N2 — statut `VERIFIED` dans la carte.** Les puces de `queueItems`, dans le même fichier `Dashboard.tsx`, comparent `v.status === 'VERIFIED'`. Or les statuts d'une demande de vérification sont `PENDING | APPROVED | REJECTED`. Une demande approuvée s'afficherait donc « En attente ».
  - **Impact actuel nul :** la carte ne lit que la file par défaut, PENDING.
  - **Si autorisée,** la correction serait `APPROVED`, comme la puce Mobile corrigée en R1.
- **Type client `VerificationQueue`.** Il décrit encore `{ items }`, ce qui explique que TypeScript n'ait détecté ni N1 ni le bug de la page.
  - **Pourquoi non aligné :** l'aligner touche `services/types.ts`, fichier hors du périmètre N1.
  - **Protection actuelle :** les deux lectures passent désormais par `lireFileVerifications` et sont couvertes par des tests.

## 12. Aucune opération distante

Aucun push vers `origin`, aucune fusion, aucun déploiement, aucune opération distante. La branche locale est `[ahead 2]` par rapport à `origin/main` (`a057385`, `3b82324`). Aucune archive ZIP n'a été produite.

---

## État des réserves et de la Phase 2

- N1 est corrigé dans le code.
- **RK1 à RK3 et R2 à R13 restent ouvertes.**
- **CA7 reste obligatoire et n'est pas exécuté.** Il porte sur le Web et sur un appareil Android réel, avec l'API de préproduction. Ses scénarios sont définis dans `docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md` §11. Il faut y ajouter, pour N1 : après une décision, la carte du tableau de bord Web se met à jour.
- R1 n'est **pas** déclaré définitivement clôturé, et la Phase 2 n'est **pas** déclarée entièrement validée tant que CA7 n'a pas été exécuté et documenté.
