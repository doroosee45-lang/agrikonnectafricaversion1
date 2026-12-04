# RAPPORT FINAL — RETRAIT LOCAL DU BACKUP MOBILE (REPRISE À L'ÉTAPE 2)

| Élément | Valeur |
|---|---|
| Date | 2026-12-03 |
| Autorisations | Retrait local du backup Mobile (étapes 1 à 7), puis correction de l'archive et reprise à l'étape 2 |
| Rapport précédent | `docs/RAPPORT_RETRAIT_LOCAL_BACKUP_MOBILE.md` : arrêt à l'étape 2, conservé sans modification |
| **Résultat** | **Retrait local réalisé. Tous les contrôles obligatoires sont conformes.** |
| En attente | Commit de retrait et suppression définitive de la quarantaine : **autorisations distinctes, non données** |

---

## 1. Contrôles obligatoires

| Contrôle | Résultat |
|---|---|
| Archive externe et empreintes | **Conforme.** `backup_lf.tar` : 279/279 identiques octet à octet au manifeste historique |
| 279 fichiers en quarantaine, sans perte ni différence | **Conforme.** 279/279 empreintes identiques avant et après le déplacement ; 279/279 `git hash-object` = blob de `e10e28c` |
| Disparition des erreurs TypeScript du backup | **Conforme.** `tsc` : code 0, **0 erreur** (528 auparavant) ; 0 fichier du backup dans le programme |
| Tests Mobile | **Conforme.** **402/402 réussis**, 0 échec, 62 suites |
| Commits R1, N1 et N2/A-B intacts | **Conforme.** Identifiants et parents inchangés ; 0 fichier V1 modifié par rapport à `HEAD` |
| `git status` final | §7 |

---

## 2. Archives externes

Emplacement : `E:/AGRIKONNECT/_ARCHIVES_HORS_DEPOT/backup_mobile_e10e28c/`. Le dossier est hors dépôt : `E:/AGRIKONNECT` n'est pas un dépôt Git.

| Fichier | Taille | SHA-256 | Statut |
|---|---|---|---|
| `backup.tar` | 1 792 000 | `1d194a77a82f169a3a647c81cf817630b6a320250ed83a3113f7f4a6d2958432` | **Première archive, conservée sans modification.** Reproductible, mais **non conforme octet à octet** : `git archive` a converti les fins de ligne en CRLF à cause de `core.autocrlf=true` (configuration globale). Contenu identique après normalisation (279/279). |
| `backup_lf.tar` | 1 761 280 | `a43d4adb338a15e183337f3fcc01ca76eea9d31c5b36a78a05a696e1f613f9e6` | **Archive de référence.** Générée par `git -c core.autocrlf=false archive --format=tar -o ".../backup_lf.tar" e10e28c apps/Mobile_src_backup_20261031_1901` (code 0). Une seconde génération donne la même empreinte : reproductible. |
| `MANIFESTE_BACKUP_e10e28c.tsv` | 92 139 | `9959956d1886a71cf666222bb219917740e288d91f20745bf084d1c0e8f7f624` | Manifeste historique des 279 fichiers |
| `*.sha256` (×3) | — | — | `sha256sum -c` : `backup.tar: OK`, `backup_lf.tar: OK`, `MANIFESTE_BACKUP_e10e28c.tsv: OK` |

**Vérification de `backup_lf.tar`.**

- Extraction avec `tar --force-local` dans un répertoire temporaire **vide** (0 fichier au départ) → 279 fichiers.
- Fichiers contenant un CR : **0**.
- Comparaison octet à octet du SHA-256 de chaque fichier à la colonne « contenu historique » du manifeste : **`OK=279 KO=0`**.
- Fichiers hors manifeste : 0.

**Aucune configuration modifiée** : l'option `-c` ne s'appliquait qu'à cette commande.

---

## 3. Quarantaine

| Élément | Valeur |
|---|---|
| Source | `apps/Mobile/Mobile_src_backup_20261031_1901/` (non suivi) |
| Destination | `E:/AGRIKONNECT/_QUARANTAINE_HORS_DEPOT/Mobile_src_backup_20261031_1901/` |
| Commande | `Move-Item -LiteralPath <source> -Destination <destination> -ErrorAction Stop`, avec un garde-fou qui arrête si la destination existe déjà |
| La source existe-t-elle encore après déplacement ? | `False` |
| Fichiers en quarantaine | 279 |

**Intégrité :**

| Contrôle | Résultat |
|---|---|
| SHA-256 brut de chaque fichier **avant** déplacement | 279 empreintes ; **0 écart** avec la colonne « octets disque » du manifeste |
| SHA-256 brut de chaque fichier **après** déplacement | 279 empreintes ; **0 écart** avec la liste d'avant |
| `git hash-object` de chaque fichier en quarantaine = blob de `e10e28c` | **OK=279 KO=0** |
| Listes d'empreintes conservées | `avant_deplacement.tsv` et `apres_deplacement.tsv`, à côté du dossier en quarantaine (SHA-256 de la liste d'avant : `fce2f57dae9d3ddff9d0cedb496382883cf9325b0be87d7868679a898d6fe1e4`) |

Rappel : `app/service-catalog.ts` est en CRLF sur le disque. Son contenu est identique au blob, comme le confirme le contrôle `hash-object`.

---

## 4. Contrôle TypeScript

**Anomalie d'outil constatée et traitée sans modification.** Lancée depuis la racine du dépôt, `npx tsc --noEmit -p apps/Mobile` ne trouve pas TypeScript (aucun `node_modules/.bin/tsc` à la racine). `npx` exécute alors un **autre** paquet nommé `tsc`, qui affiche « This is not the tsc command you are looking for » et renvoie le code 1. **Aucune compilation n'a eu lieu.**

J'ai donc lancé la commande avec le compilateur installé dans le projet Mobile, **même configuration, même cible** :

```
apps/Mobile/node_modules/.bin/tsc --version          → Version 6.0.3
apps/Mobile/node_modules/.bin/tsc --noEmit -p apps/Mobile
→ code 0 ; erreurs : 0
--listFilesOnly : fichiers du backup dans le programme = 0 ; fichiers du projet hors node_modules = 273
```

Les 273 fichiers correspondent exactement aux 273 fichiers hors backup mesurés lors du contrôle précédent : avec le backup, le programme en comptait 273 + 279. Les 528 erreurs ont disparu et **aucune nouvelle erreur** n'apparaît. C'est la preuve directe annoncée au §5.4 du contrôle final.

---

## 5. Tests Mobile

Commande : `node --test --experimental-strip-types tests/*.test.mts`, lancée dans `apps/Mobile` (Node v26.13.0) → code 0.

```
ℹ tests 402
ℹ suites 62
ℹ pass 402
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

Corrections V1 couvertes, entre autres :

- `▶ R1 / VER-03 — module partagé decision-verification.ts` → `✔`, dont « T8 — contrat `operations` du backend » et « T9 — Mobile : décision EN LIGNE uniquement ; statut APPROVED, jamais VERIFIED » ;
- parité de navigation Web ↔ Mobile ;
- périmètre V1.

Un avertissement Node non bloquant apparaît : `MODULE_TYPELESS_PACKAGE_JSON` sur `src/lib/decision-verification.ts`. Il existait déjà et n'a rien à voir avec le retrait.

---

## 6. Commits R1, N1 et N2/A-B

| Commit | Identifiant complet | Parent |
|---|---|---|
| R1 / VER-03 | `a057385632b99e6e1e100f783e07bfd4f4d54c95` | `5dcd636` |
| N1 | `3b823241e6f614c08324a90db282c5d8da4a4c5f` | `a057385` |
| N2/A-B | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `3b82324` |

- `git merge-base --is-ancestor 5dcd636 HEAD` : la chaîne est intacte (3 commits au-delà de `5dcd636`).
- Les 16 fichiers touchés par ces trois commits sont **identiques à `HEAD`** (0 modifié).
- `HEAD` = `1dbbb3e8bbbeef164d7c9dca124554047f128e33`, inchangé.

---

## 7. État Git

| Élément | Avant la reprise | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| HEAD | `1dbbb3e8…` | `1dbbb3e8…` |
| `origin/main` (référence locale) | `5dcd636a…` | `5dcd636a…` |
| Indexés | 0 | 0 |
| Suivis supprimés (`apps/Mobile_src_backup_20261031_1901/`, **non restaurés**) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 14, dont `apps/Mobile/Mobile_src_backup_20261031_1901/` | 14 : la ligne du backup a **disparu**, le présent rapport s'ajoute |
| `gerenere.md` (SHA-256) | `ead0fb5c…` | `ead0fb5c…` |

`git status --porcelain=v1 -b` final, hors les 279 lignes ` D apps/Mobile_src_backup_20261031_1901/…` :

```
## main...origin/main [ahead 3]
?? docs/AUDIT_COMPARATIF_BACKUP_MOBILE.md
?? docs/CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md
?? docs/CADRAGE_ENVIRONNEMENT_PREPROD_ISOLE_CA7.md
?? docs/CADRAGE_N2_VERIFICATIONQUEUE_PHASE2.md
?? docs/CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md
?? docs/COMPLEMENT_CADRAGE_CA7_DERNIERS_CONTROLES.md
?? docs/COMPLEMENT_FINAL_DECISIONS_CA7.md
?? docs/CONTROLE_FINAL_BACKUP_MOBILE_AVANT_DEC2.md
?? docs/RAPPORT_CONTROLE_FINAL_PREREQUIS_CA7_PHASE2.md
?? docs/RAPPORT_CORRECTION_N1_DASHBOARD_ADMIN_V1.md
?? docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md
?? docs/RAPPORT_RETRAIT_LOCAL_BACKUP_MOBILE.md
?? gerenere.md
```

Le présent rapport, créé ensuite, s'ajoute à cette liste.

---

## 8. Ce qui n'a pas été fait

- Aucune suppression : ni de la quarantaine, ni de `backup.tar`, ni d'aucun autre fichier.
- Aucun `git add`, `commit`, `push`, `fetch`, `pull`, `merge`, `rebase` ni `restore`. Le chemin suivi n'a **pas** été restauré.
- Aucune réintégration de fichiers du backup dans `apps/Mobile/src`.
- Aucune modification de code actif, de configuration (y compris Git) ni de tests.
- ACADEMIA, Marketplace, Supabase, Render, EAS et CA7 non touchés.

## 9. Retour arrière possible (non exécuté)

```powershell
Move-Item -LiteralPath "E:\AGRIKONNECT\_QUARANTAINE_HORS_DEPOT\Mobile_src_backup_20261031_1901" -Destination "<dépôt>\apps\Mobile\Mobile_src_backup_20261031_1901"
```

Autre possibilité : reconstituer depuis `backup_lf.tar` ou depuis `e10e28c`.

## 10. Autorisations distinctes encore nécessaires

| # | Opération |
|---|---|
| AUT-R6 | Commit de retrait : `git add -A -- apps/Mobile_src_backup_20261031_1901` + `git commit` (enregistre la suppression des 279 fichiers suivis ; récupérables via `e10e28c`) |
| AUT-R7 | Suppression définitive de la quarantaine `E:/AGRIKONNECT/_QUARANTAINE_HORS_DEPOT/Mobile_src_backup_20261031_1901/` (les archives restent) |
| — | CA7 reste interdite ; la Phase 2 V1 reste ouverte et non validée |
