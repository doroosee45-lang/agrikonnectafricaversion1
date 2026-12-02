# AGRIKONNECT AFRICA V1 — Finition des pages publiques et contenu public pilote

- **Date :** 2026-12-02
- **Base :** `main` @ `659e6da`

## 1. Pages publiques plus compactes (web et mobile)

**Principe :** les espacements sont réduits **uniquement sur les pages publiques**. Les espaces connectés (administration, producteur, organisation…) gardent leurs espacements. Aucune couleur, police ni grille n'est modifiée.

| Couche | Changement |
|---|---|
| Web, `components/ui/Section.tsx` | Nouvelle variante `dense` : `clamp(28px, 4vw, 44px)` vertical au lieu de 64 px (`ESPACEMENT_SECTION_DENSE`). Le comportement par défaut est inchangé. |
| Web, pages publiques | `dense` sur toutes les sections (accueil : 15 ; annuaire, profil d'exploitation, blog, article, actualités, mentions, langue/pays). Bandeaux de 80 px → `clamp(36px, 5vw, 52px)`, de 64 px → `clamp(28px, 4vw, 44px)`, de 48 px → `clamp(24px, 4vw, 36px)`. Marges de titres de 32 px → 20 px. |
| Web, `theme/tokens.css` | 12 règles resserrées : intro de l'accueil, Services (catalogue, domaines, en-têtes), détail de service, À propos (intro, sections, gouvernance, clôture) et leur variante petit écran. |
| Mobile, écrans et composants publics | Variante `compact` existante (32 px au lieu de 64 px) appliquée à 40 fichiers : accueil (`components/public-site/home/*`), à propos, actualités, contact, FAQ, producteurs, coopératives, services, explorer, mentions, page 404. |

**Données réelles :** les sections de données publiques interrogent l'API (`/public/farms`, `/public/map`, `/public/soil-stats`, `/public/blog-posts`). Les chiffres affichés citent leur source. Aucun KPI n'est codé en dur.

**Couleurs :** la consigne citait `#1B4332`, `#BC4749` et `#D6A64F`. Le design system web utilise `--vert-800 #124c34` et la gamme `--terre-*`. **Aucune couleur n'a été changée** (`V1.md` §8.4 : conserver la charte existante). L'alignement des jetons sur ces valeurs reste une décision à prendre.

## 2. Contenu public pilote (`backend/scripts/seed-v1-pilote-rdc.mjs`)

**Ajout idempotent, indépendant de la création des comptes :**
- exploitations retrouvées par **nom** dans l'organisation propriétaire, articles par **slug** ;
- uniquement les vrais services : `farms.create` (en transaction : audit et outbox), `farms.publish` (audit et `farm.visibility_changed`), `blog.createPost` / `updatePost` (audit) ;
- simulation par défaut : le rapport de l'état du contenu public est en lecture seule.

| Contenu | Propriétaire | Détails |
|---|---|---|
| Ferme Pilote Agro-Écologique de Kikwit — Kwilu | compte producteur (Kwilu) | FAMILIALE, −5.0300 / 18.8050, 4,5 ha, manioc et maïs, **publique** |
| Domaine Agricole de Maluku — Kinshasa | coopérative CAK (Kinshasa) | SEMI_INDUSTRIELLE, −4.0700 / 15.5300, 12 ha, manioc et maïs, **publique** |
| Lancement de la plateforme numérique AgriKonnect Africa en RDC | Équipe AgriKonnect Africa | publiée |
| Bonnes pratiques d'itinéraires techniques pour le manioc et le maïs dans le Grand Bandundu | idem | publiée (conseils généraux, sans chiffre de rendement) |
| Traçabilité des parcelles et structuration des coopératives agricoles | idem | publiée |

**À noter :**
- **Il n'existe pas de champ « statut » sur les exploitations.** « Active et publique » signifie `deletedAt` vide et `isPublic: true`.
- **Images des articles :** images du site AgriKonnect (`https://agrikonnectweb.onrender.com/assets/…`), vérifiées en 200. Leur nom dépend d'une empreinte de leur contenu : il change si l'image change.
- **Contenu de recette :** aucune statistique, aucun partenaire, aucun résultat inventé.

**Exécution sur `uatx***` (autorisée) :**
- simulation : les 7 comptes pilotes existent déjà, donc **aucun compte créé ni modifié** ; 2 exploitations et 3 articles à créer ;
- `--appliquer` : 2 exploitations créées et publiées, 3 articles publiés ;
- relance en simulation : tout est « présent », l'idempotence est vérifiée ;
- API locale branchée sur `uatx***` : `GET /public/farms` → 2, `GET /public/blog-posts` → 3, `GET /public/map` → 2 points.

**Réserve :** la production Render utilise une autre base et un code antérieur : ce contenu **n'y apparaît pas**.

## 3. Vérifications

| Contrôle | Résultat |
|---|---|
| `npm run test:v1` | unitaires 538/542 (0 échec, 4 ignorés) · bout en bout 13/13 |
| Web `tsc --noEmit` / `vite build` | 0 erreur / OK |
| Web `vitest`, fichier par fichier | **68/68**. `perimetre-v1` a eu **1 échec à deux reprises**, à chaque fois lancé juste après une compilation de plusieurs minutes, et passe 5/5 à chaque relance seule. Ses tests parcourent toutes les sources (0,8 à 1,4 s à vide), pour un délai par défaut de 5 s. Hypothèse : dépassement de délai sous charge. **Non prouvé** : l'erreur exacte n'a pas été capturée. `home` et `hero-carousel` n'avaient pas démarré (ressources), puis 5/5 et 3/3 seuls. |
| Mobile `tsc --noEmit` | 0 erreur |
| Mobile `node --test tests/*.mts` | **354/354** |

**Non vérifié :** le rendu visuel réel (aucune capture navigateur ni appareil dans cette intervention).
