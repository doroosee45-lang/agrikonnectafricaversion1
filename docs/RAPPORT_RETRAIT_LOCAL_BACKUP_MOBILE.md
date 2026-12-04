# RAPPORT — RETRAIT LOCAL DU BACKUP MOBILE : PROCÉDURE ARRÊTÉE À L'ÉTAPE 2

| Élément | Valeur |
|---|---|
| Date | 2026-12-03 |
| Autorisation | Retrait local du backup Mobile, étapes 1 à 7 |
| **Statut** | **ARRÊTÉ.** Le contrôle d'intégrité de l'archive (étape 2) a échoué : **0 fichier conforme sur 279** en comparaison octet à octet. Conformément à la consigne (« si un contrôle échoue, arrêter immédiatement »), le retrait **n'a pas été poursuivi**. |
| Dossier du backup | **Toujours en place** : `apps/Mobile/Mobile_src_backup_20261031_1901/`, 279 fichiers, non déplacé |
| Quarantaine | **Non créée** |

---

## 1. Étapes réalisées

| Étape | Statut | Preuve |
|---|---|---|
| Pré-contrôles | Conforme | Backup : 279 fichiers ; suivis supprimés : 279 ; indexés : 0 ; autres modifiés : 0 ; `E:/AGRIKONNECT` n'est pas un dépôt Git (`fatal: not a git repository`), il convient donc pour l'archive et la quarantaine |
| 1. Archive externe depuis `e10e28c` | Réalisée | `git archive --format=tar -o "E:/AGRIKONNECT/_ARCHIVES_HORS_DEPOT/backup_mobile_e10e28c/backup.tar" e10e28c apps/Mobile_src_backup_20261031_1901` → code 0. SHA-256 de `backup.tar` : `1d194a77a82f169a3a647c81cf817630b6a320250ed83a3113f7f4a6d2958432` (1 792 000 octets). Une seconde génération donne la **même** empreinte : l'archive est reproductible sur ce poste. Le manifeste `MANIFESTE_BACKUP_e10e28c.tsv` (SHA-256 `9959956d1886a71cf666222bb219917740e288d91f20745bf084d1c0e8f7f624`) et les deux fichiers `.sha256` ont été copiés à côté ; `sha256sum -c` → `OK` pour les deux. |
| 2. Vérification des 279 empreintes | **ÉCHEC, arrêt** | Voir §2 |
| 3. Quarantaine | **Non exécutée** | — |
| 4. Intégrité en quarantaine | **Non exécutée** | — |
| 5. `npx tsc --noEmit -p apps/Mobile` | **Non exécutée** | — |
| 6. Tests Mobile | **Non exécutés** | — |

Incident d'outil, sans effet : la première extraction a échoué parce que GNU `tar` interprète `E:` comme un hôte distant (« Cannot connect to E: resolve failed »). Elle a été relancée avec `--force-local` : 279 fichiers extraits dans un répertoire temporaire hors dépôt, aucun fichier en plus.

---

## 2. Échec du contrôle et diagnostic

**Résultat brut :** contenu extrait comparé au SHA-256 du contenu historique (manifeste, colonne 7) → `OK=0 KO=279`.

**Diagnostic (lecture seule) :**

| Mesure (`app/_layout.tsx`) | Blob `e10e28c` | Fichier extrait de l'archive |
|---|---|---|
| Taille | 8 257 octets | 8 490 octets (+233) |
| Octets CR | 0 | 233 |
| Octets LF | 233 | 233 |

| Contrôle complémentaire | Résultat |
|---|---|
| Fichiers extraits contenant des CR | **279/279** |
| SHA-256 après conversion CRLF→LF, comparé au manifeste | **OK = 279, KO = 0** |
| Configuration en cause | `core.autocrlf=true`, défini dans la configuration Git **globale** de l'utilisateur (`C:/Users/ASUS/.gitconfig`) |

**Cause.** Avec `core.autocrlf=true`, `git archive` applique la conversion de sortie (LF → CRLF) aux fichiers texte. L'archive contient donc le **bon contenu**, mais avec des fins de ligne CRLF. Elle n'est **pas identique octet pour octet** aux blobs historiques, qui sont en LF.

**Conséquence.** Le contenu n'est ni perdu ni altéré : les 279 fichiers sont identiques une fois les fins de ligne normalisées. Mais l'exigence « 279/279 obligatoirement conformes » n'est pas remplie au sens strict, d'où l'arrêt.

---

## 3. Correction proposée (NON exécutée, autorisation requise)

Régénérer l'archive **sans conversion** de fins de ligne, sans modifier aucune configuration (l'option `-c` ne vaut que pour cette commande) :

```bash
git -c core.autocrlf=false archive --format=tar \
  -o "E:/AGRIKONNECT/_ARCHIVES_HORS_DEPOT/backup_mobile_e10e28c/backup_lf.tar" \
  e10e28c apps/Mobile_src_backup_20261031_1901
```

Vérifications à refaire :

1. SHA-256 de l'archive, consigné dans un fichier `.sha256`.
2. Extraction avec `tar --force-local` dans un répertoire temporaire vide.
3. Comparaison **octet à octet** au manifeste : **279/279 attendus**.

L'archive actuelle `backup.tar` (CRLF) serait conservée et étiquetée « non conforme octet à octet », ou supprimée. C'est un fichier hors dépôt créé par cette procédure ; sa suppression demande votre accord.

**Précision pour l'étape 4 (quarantaine).** Le dossier sur le disque mélange LF (278 fichiers) et CRLF (`app/service-catalog.ts`). La conformité en quarantaine sera donc vérifiée de deux façons :

- (a) SHA-256 de chaque fichier **avant et après** le déplacement : identité octet à octet ;
- (b) `git hash-object` égal au blob de `e10e28c` pour les 279 fichiers.

---

## 4. Commits et fichiers V1 : intacts

| Contrôle | Résultat |
|---|---|
| `a057385` (R1), `3b82324` (N1), `1dbbb3e` (N2/A-B) | Présents, inchangés (`git rev-parse`) ; `HEAD` = `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| Fichiers suivis hors backup modifiés | 0 |
| Index | vide |

---

## 5. Opérations non exécutées

- Aucun déplacement du backup ; aucune quarantaine créée.
- Aucun `tsc` ni test lancé pendant cette procédure, car elle a été arrêtée avant l'étape 5.
- Aucun `git add`, `commit`, `push`, `fetch`, `pull`, `merge`, `rebase` ni `restore`. Aucune modification de fichier actif, de configuration (Git compris) ou de test.
- Aucune restauration du chemin suivi ; aucune réintégration dans `apps/Mobile/src`.
- ACADEMIA, Marketplace, Supabase, Render, EAS et CA7 non touchés ; `gerenere.md` inchangé (`ead0fb5c…`).

**Écritures effectuées :**

- hors dépôt : `E:/AGRIKONNECT/_ARCHIVES_HORS_DEPOT/backup_mobile_e10e28c/`, qui contient `backup.tar`, `backup.tar.sha256`, `MANIFESTE_BACKUP_e10e28c.tsv` et `MANIFESTE_BACKUP_e10e28c.tsv.sha256` ;
- dans le scratchpad de session : extraction de contrôle ;
- dans le dépôt : le présent rapport uniquement.

## 6. État Git

| Élément | Avant | Après (arrêt) |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | identique |
| HEAD / `origin/main` (local) | `1dbbb3e8…` / `5dcd636a…` | identiques |
| Indexés | 0 | 0 |
| Suivis supprimés (`apps/Mobile_src_backup_20261031_1901/`) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 13 : 11 documents `docs/` + `gerenere.md` + `apps/Mobile/Mobile_src_backup_20261031_1901/` | 14 : les mêmes + `docs/RAPPORT_RETRAIT_LOCAL_BACKUP_MOBILE.md` |

**En attente :** votre autorisation de régénérer l'archive sans conversion (§3) et de **reprendre** la procédure à l'étape 2.
