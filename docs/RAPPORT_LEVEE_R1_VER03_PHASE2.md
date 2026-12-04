# RAPPORT — LEVÉE DU BLOQUANT R1 / VER-03 (Phase 2 Web & Mobile)

- Date : 2026-12-03
- Branche : `main` (locale)
- Commit local : `a057385632b99e6e1e100f783e07bfd4f4d54c95`, **non poussé**
- Base : `5dcd636`
- Cadrage : `docs/CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md`
- Décisions appliquées : D-R1-1, D-R1-2, D-R1-3, D-R1-4

---

## 1. Synthèse

**Diagnostic / RCA.** `5dcd636` a supprimé l'écran Mobile `admin/operations.tsx`. C'était la seule interface, sur les deux plateformes, qui permettait de statuer sur une demande de vérification. Il y avait aussi deux défauts côté Web :

- la page `Verifications.tsx` lisait `data.items`, alors que `paginated()` place le tableau directement dans `data`. La file affichée était donc toujours vide ;
- `ResourcePage` ne rend aucune action de ligne.

**Correction.**

- **Route de décision.** Approuver et Refuser sont rétablis sur les **deux** plateformes, via la route existante `POST /admin/operations/verification/:id/moderate` (D-R1-1). Cette route délègue à `verification.service#review` et ajoute une notification in-app. C'est la seule voie qui atteint aussi les comptes inscrits par téléphone, dont l'e-mail technique est en `@phone.agrikonnect.local`.
- **File Web.** Elle lit désormais `data` (D-R1-3), avec un test de régression.
- **Mobile.** La décision se fait en ligne uniquement, et la puce `VERIFIED` devient `APPROVED`.
- **Règles partagées.** Elles sont centralisées dans un module unique, `src/lib/decision-verification.ts`, byte-identique sur Web et Mobile.

**Impact.**

- Un ADMIN ou SUPER_ADMIN peut de nouveau instruire une demande depuis le Web ou le Mobile.
- Aucune modification backend, de schéma, de permission ni de migration.
- Les réserves RK1–RK3 et R2–R13 restent ouvertes (§10).
- CA7 n'est **pas** réalisé (§11).

**Verdict.** Côté code, R1 est levé : les tests automatisés et la non-régression sont verts. La clôture définitive de R1 reste **conditionnée à CA7**, à valider sur un appareil réel avec l'API de préproduction.

## 2. Fichiers exacts

Les 8 fichiers sont tous dans la liste autorisée. Aucun fichier supplémentaire n'a été nécessaire.

| Fichier | Nature | Lignes |
|---|---|---|
| `apps/web/src/pages/admin/Verifications.tsx` | réécrit (page autonome, sans ResourcePage) | +219/−24 |
| `apps/web/src/lib/decision-verification.ts` | nouveau (module partagé) | +172 |
| `apps/web/src/services/types.ts` | `Verification.documents` : forme réelle | +10/−1 |
| `apps/web/tests/admin-verifications.test.tsx` | nouveau (9 tests) | +212 |
| `apps/Mobile/src/app/admin/verifications.tsx` | réécrit (en ligne uniquement) | +211/−23 |
| `apps/Mobile/src/lib/decision-verification.ts` | nouveau, byte-identique au Web | +172 |
| `apps/Mobile/src/services/api/types.ts` | `Verification.documents` : forme réelle | +10/−1 |
| `apps/Mobile/tests/decision-verification.test.mts` | nouveau (10 tests) | +154 |

Total : `8 files changed, 1160 insertions(+), 49 deletions(-)`.

**Fichiers de traduction.** Ils ne sont pas modifiés : les libellés FR/EN sont dans le module partagé, ce qui garantit des textes identiques sur Web et Mobile.

**`VerificationQueue`.** Le type est volontairement inchangé : le modifier aurait imposé de toucher `Dashboard.tsx`, qui n'est pas autorisé (voir §10, constat N1).

**Hors commit.** Deux documents restent non suivis et hors commit, parce que `docs/` n'est pas dans la liste autorisée. Ils sont livrés dans le ZIP :

- `docs/CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md` ;
- ce rapport.

## 3. Absence de modification backend

```
$ git diff --name-only -- backend supabase        (avant commit)
(vide)
$ git status --porcelain -- backend supabase
(vide)
$ git show --stat HEAD  → seuls apps/web/** et apps/Mobile/** (8 fichiers)
```

Rien n'a été modifié dans les domaines suivants :

- routes, schémas Zod, permissions, rôles ;
- migrations, Supabase, EAS ;
- temps réel, MapPage ;
- ACADEMIA, Marketplace.

Aucune autre correction de `5dcd636` n'a été retirée ni réécrite. `admin/operations.tsx` n'est pas restauré.

`gerenere.md` est intact, non suivi et hors commit :

```
ead0fb5cdc97b92b469d5f1a8a2e3e6f32aa18a92e0aca4f6291925066d9bbcb *gerenere.md
```

## 4. Respect du contrat `operations`

Chaque point est vérifié **contre la source backend**, lue par `apps/Mobile/tests/decision-verification.test.mts` (T8).

| Exigence | Implémentation | Preuve |
|---|---|---|
| Route `POST /admin/operations/verification/:id/moderate` | `adminApi.moderateOperation(ENTITE_VERIFICATION, id, corpsDecision(...))` sur les 2 écrans | T9 (scan source Web + Mobile), T2 Web (appel exact) |
| Permission `admin.users`, sans droit nouveau | `peutDecider` : PENDING **et** (`admin.users` ou `*`). Un compte doté seulement de `verifications.review` ne voit aucune action. | T4 Web + Mobile ; `authorize('admin.users')` lu dans `admin.operations.routes.js` |
| Approuver / Refuser seulement, jamais « suspendre » | `DECISIONS = ['approve','reject']` ; aucun bouton Suspendre | T4, T9 ; `decision === 'suspend' → ApiError.badRequest` lu dans le service |
| Motif obligatoire 3..200, refus ≥ 5, mêmes règles sur les 2 plateformes | `verifierMotif` ; boutons inactifs ; aucune requête si la règle locale échoue | T3 Web + Mobile ; `.min(3)`, `.max(200)`, `reason.length >= 5` lus dans les schémas |
| Anti double soumission | bouton `disabled` pendant `isPending` + garde dans le gestionnaire | T2+T7 Web (double clic → 1 appel) ; T9 (même garde sur Mobile) |
| Erreurs 403 / 404 / 409 / 400 / 422 / réseau | `messageErreurDecision`. 404/409 → file relue ; 403/400/422 → message serveur conservé. | T5, T6 Web ; T5/T6 Mobile |
| Rafraîchissement file + compteurs | invalidation de `['verifications']`, `['admin','dashboard']`, `['admin','horizon','verifications']`, `['admin','executive-dashboard']` | T7 Web (spy) + Mobile (clés vérifiées contre les sources) |
| Décision enregistrée ≠ remise effective | `notified: true` → « une notification a été **adressée** » ; `false` → « aucun destinataire identifié ». Jamais « reçue ». | T2 Web ; `notificationAdressee` (Mobile) |
| Mobile en ligne uniquement | appel HTTP direct, sans import de `ecrituresHorsLigne` ni appel à `ecrireOuMettreEnFile` ; mention « Décision possible en ligne uniquement » | T9 Mobile |
| Puce Mobile `APPROVED` (et non `VERIFIED`) | `TON_STATUT` : APPROVED → success | T9 Mobile |

Le serveur reste l'autorité finale. Les règles locales évitent seulement un aller-retour : en cas de 403 (instruction par un tiers) ou de 409 (déjà traitée), c'est la réponse du serveur qui s'affiche.

## 5. Résultats T1–T10

| # | Contrôle | Où | Résultat |
|---|---|---|---|
| T1 | File = `data` (tableau), total `meta.total`, filtre de statut. **Régression : échoue si le client relit `data.items`.** | Web ×2, Mobile ×1 | **PASS**. Mutation prouvée : remplacer la lecture par `.items` fait échouer T1 Web ; fichier restauré, hash identique `8198dd67…eabb643`. |
| T2 | Corps exact `{decision, reason}` (motif nettoyé) pour approuver et refuser | Web ×2 | **PASS** |
| T3 | Motif vide/court/long → boutons inactifs, aucune requête | Web ×1, Mobile ×1 | **PASS** |
| T4 | Actions sur PENDING seulement, avec `admin.users` seulement ; aucun « Suspendre » | Web ×1, Mobile ×1 | **PASS** |
| T5 | 409 → message « déjà traitée » + file relue | Web ×1, Mobile ×1 | **PASS** |
| T6 | 403 (message serveur, pas de relecture), 422, réseau | Web ×2, Mobile ×1 | **PASS** |
| T7 | Invalidation file + compteurs ; un seul appel malgré un double clic | Web ×1, Mobile ×1 | **PASS** |
| T8 | Module byte-identique Web ↔ Mobile ; règles alignées sur les **sources** backend | Mobile ×2 | **PASS** |
| T9 | Écrans : même contrat, module partagé, en ligne uniquement, APPROVED, anti double soumission | Mobile ×3 (Web + Mobile scannés) | **PASS** |
| T10 | Suites complètes Web / Mobile / backend | §6, §7 | **PASS** |

**Limite déclarée (T9).** La suite Mobile (`node --test`) n'a pas de moteur de rendu React Native. Le comportement interactif de l'écran Mobile est donc couvert par l'analyse de source et par la logique partagée, déjà exercée en rendu par les tests Web. Le rendu réel sur appareil relève de CA7.

## 6. Tests Web et Mobile

Les commandes ont été exécutées localement le 2026-12-03 ; les journaux complets sont dans le ZIP (`preuves/`).

| Plateforme | Commande | Code de sortie | Résultat |
|---|---|---|---|
| Web | `cd apps/web && npx vitest run` | 0 | `Test Files 11 passed (11)` · `Tests 89 passed (89)` (80 existants + 9 nouveaux) |
| Web | `npx tsc --noEmit` | 0 | aucune erreur |
| Web | `npx vite build` | 0 | `✓ built in 11.09s` (avertissement de taille de chunk, préexistant) |
| Mobile | `cd apps/Mobile && node --test --experimental-strip-types tests/*.test.mts` | 0 | `tests 402` · `pass 402` · `fail 0` (dont 10 nouveaux) |
| Mobile | `npx tsc --noEmit` | 0 | aucune erreur |
| Mobile | `npx expo-doctor` | 0 | `20/20 checks passed. No issues detected!` |

## 7. `npm run test:v1` (backend, contrôle seul)

`cd backend && npm run test:v1` → **code de sortie 0**. Aucun fichier backend n'a été modifié.

| Bloc | tests | pass | fail | skipped |
|---|---|---|---|---|
| Unitaires / contrats | 565 | 564 | 0 | 1 |
| Parcours de bout en bout (PostgreSQL embarqué, 5 fichiers) | 39 | 39 | 0 | 0 |

**Test ignoré.** Le test ignoré est préexistant : « QR lot … # V3 — traçabilité publique non montée dans la V1 ». Il est sans lien avec R1.

**Couverture du contrat utilisé.** La suite contient `✔ verification : approve → APPROVED ; suspend → refus explicite`.

**Ligne `prisma:error`.** Le journal contient une ligne `prisma:error` sous `E2 — deux révocations simultanées…`. C'est l'erreur de concurrence attendue et journalisée, dans un test **réussi**.

## 8. Diff et commit local

**Diff.** Le diff complet est revu avant commit : seuls les 8 fichiers autorisés figurent dans `git diff --cached --name-only`. Le patch est livré dans le ZIP :

- `r1-diff-complet.patch` ;
- `0001-…patch` (`git format-patch`).

```
a057385 fix(v1): levée du bloquant R1 / VER-03 — décision sur les vérifications Web & Mobile
5dcd636 fix(v1): remédiation pré-production Web & Mobile (audit Phase 2 W-H1..WM-F9)
```

**Commit.** Le commit est **additif**. Il ne contient ni revert, ni amend, ni rebase, ni push, ni merge.

## 9. État Git final

```
## main...origin/main [ahead 1]
?? docs/CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md
?? docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md
?? gerenere.md
```

`apps/Mobile/.metro-cache` est exclu de l'affichage : il est suivi depuis `e10e28c`, voir R-cache ci-dessous.

**Opérations distantes.** Aucun push vers origin, aucune fusion, aucun déploiement, aucune opération distante. Le push, la fusion et le déploiement nécessitent une autorisation distincte.

## 10. Réserves maintenues

**RK1 à RK3.** Ces réserves restent documentées, sans changement backend (D-R1-4) :

| Réserve | Statut |
|---|---|
| RK1 | Pièces jointes : seules les métadonnées (nom) sont affichées ; aucune route V1 ne délivre le fichier. **Ouverte.** |
| RK2 | Selon le cadrage. **Ouverte**, inchangée. |
| RK3 | Selon le cadrage. **Ouverte**, inchangée. |

**R2 à R13.** Toutes **ouvertes**, aucune n'est traitée ici. Rappels :

- **R2.** Android 37/36/24 est conforme (Expo 58, Google Play), mais aucun build n'a été réalisé.
- **R7.** Import Web possible sans aperçu.
- **R8.** Message d'erreur d'export perdu.
- **R9.** `features/calls/realtime.ts` Web n'a pas de garde `REALTIME_ENABLED`.
- Les autres réserves sont selon le rapport de contrôle final.

**Nouveau constat N1 (non corrigé, autorisation demandée).**

- **Où :** `apps/web/src/pages/admin/Dashboard.tsx:97` lit aussi `r.data?.items ?? []`.
- **Effet :** la carte « vérifications » du tableau de bord Web admin est toujours vide.
- **Pourquoi non corrigé :** le fichier n'est pas dans la liste autorisée.
- **Correction proposée :** une ligne, `lireFileVerifications(r.data)`, plus un test.
- **À noter :** le tableau de bord Mobile, qui utilise `listItems(result.data)`, n'est pas concerné.

**R-cache (constat antérieur).** 9 916 fichiers `apps/Mobile/.metro-cache` sont suivis depuis `e10e28c` ; ils n'ont pas été touchés.

**Remarque sur les permissions.** `verifications.review` (lecture de la file) et `admin.users` (décision) correspondent toutes deux à ADMIN_ROLES (ADMIN, SUPER_ADMIN). L'écran exige la seconde pour afficher les actions. Aucun droit n'est accordé à MODERATOR.

## 11. Statut CA7

**CA7 n'est PAS réalisé.** Il faut une validation sur un appareil réel (Android) et sur le Web, connectés à l'API de préproduction, avec les scénarios suivants :

1. Approuver une demande PENDING ;
2. Refuser une demande PENDING ;
3. Tenter de rejouer une décision (409) ;
4. Tenter de statuer sur la demande de sa propre organisation (403) ;
5. Tester le mode avion (message réseau, aucune mise en file) ;
6. Vérifier la notification in-app reçue par le demandeur, y compris un compte inscrit par téléphone ;
7. Vérifier la mise à jour des compteurs du tableau de bord.

Les tests automatisés **ne remplacent pas** CA7. La clôture de R1 en dépend.

## 12. Archive de livraison

- Fichier : `livraison-R1-VER03-a057385.zip`, produit hors dépôt.
- Contenu :
  - les 8 fichiers du commit ;
  - les patchs ;
  - les journaux de tests ;
  - le cadrage ;
  - ce rapport ;
  - `SHA256SUMS.txt`.
- Exclusions : aucun secret (vérifié), aucun `node_modules`, aucun cache.

**Empreinte.** Le SHA-256 de l'archive ne peut pas figurer dans l'archive elle-même. Il est donné dans le message de livraison et dans le fichier voisin `livraison-R1-VER03-a057385.zip.sha256`.
