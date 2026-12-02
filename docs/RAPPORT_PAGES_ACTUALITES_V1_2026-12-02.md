# Rapport — Pages Actualités (liste + lecture), gabarit public et parité Web ↔ Mobile (V1)

Date : 2026-12-02 · Branche : `main` · Périmètre : V1 uniquement (Bloc 1).

## 1. Ce qui a été fait

### Web (`apps/web`)
| Élément | Fichier | Contenu |
|---|---|---|
| Hero compact public | `src/components/public/PublicPageHero.tsx` (nouveau) | Bandeau vert (VERT 900→700), sur-titre terre, titre, sous-titre, bouton de retour en pilule. |
| Carte d'actualité | `src/components/public/CarteActualite.tsx` (nouveau) | Image 16/9 avec repli local (`champs-manioc.jpg`) si absente ou en erreur, titre, extrait limité à 5 lignes, bouton « Lire l'actualité ». |
| Section accueil | `src/pages/public/BlogNewsSection.tsx` | Exactement 3 articles (`ACTUALITES_ACCUEIL = 3`), les plus récents (tri `publishedAt` décroissant par l'API), puis « Voir toutes les actualités » → `/public/blog`. |
| Liste | `src/pages/public/Blog.tsx` | Hero « Actualités & Publications AgriKonnect Africa » + sous-titre + « ← Retour à l'accueil », grille complète (pagination interne par 20), pied de page public (AppLayout). |
| Lecture | `src/pages/public/BlogPost.tsx` | Hero (« Actualité · date », titre, « ← Retour aux actualités »), image grand format, auteur + date, chapô, texte intégral, bouton de retour en fin d'article ; état « introuvable » sur 404. |
| i18n | `src/i18n/ui.fr.ts`, `ui.en.ts` | 10 clés `actu*` (fr/en). |

### Mobile (`apps/Mobile`)
| Élément | Fichier | Contenu |
|---|---|---|
| Contrat API | `src/services/api/endpoints.ts`, `types.ts`, `src/services/query.ts` | `publicApi.blogPosts` / `publicApi.blogPost` (anonymes), types `BlogPostSummary` / `BlogPost`, clés de cache identiques au Web. |
| Composants partagés | `src/components/public-site/actualites/Actualites.tsx` (nouveau) | `CarteActualite` (image 16/9 + repli, titre, `numberOfLines={5}`, « Lire l'actualité »), `SectionActualitesAccueil` (3 articles + « Voir toutes les actualités »), `PageListeActualites`, `PageLectureActualite`. |
| Routes | `src/app/actualites.tsx`, `actualites/[id].tsx` | Remplacent l'ancien journal statique (`RELEASE_TRACK`) par les actualités de l'API ; le paramètre est le slug. |
| Routes miroir | `src/app/public-site/actualites.tsx`, `public-site/actualites/[id].tsx` | Mêmes pages, base `/public-site/actualites`. |
| Accueil | `src/components/public-site/home/WebHomeSections.tsx` | `ResourcesSection` (4 cartes statiques dont le bouton menait à l'inscription) affiche désormais les 3 articles de l'API. |
| i18n | `src/i18n/ui.fr.ts`, `ui.en.ts` | Clés `actu*` + `aucunArticlePubliePourLeMoment`, `retrouvezLesArticlesAgricolesPubliesPar` (mêmes textes que le Web). |

### Seed pilote (`backend/scripts/seed-v1-pilote-rdc.mjs`)
- 4e article ajouté : `annuaire-carte-exploitations-publiques` (image `carte-parcelle` du site, https).
- Dates de publication fixes et échelonnées : 10/11, 17/11, 24/11 et 01/12/2026 (09:00 UTC).
- `blog.createPost` date toujours la publication à « maintenant ». Le seed aligne donc ensuite `publishedAt` par `prisma.blogPost.update`, seulement si la date diffère, et écrit une entrée d'audit `recette.v1.actualite_datee`.

## 2. Preuves

| Vérification | Résultat |
|---|---|
| Seed en simulation (base V1 uatx…) | 2 exploitations présentes et publiques ; 3 articles « à dater » ; 1 « à créer ». |
| Seed `--appliquer` (base V1 uatx…) | 1 article créé et publié ; 4 dates alignées ; aucun compte créé. |
| Relance en simulation | 4 articles « présente et publiée », aucune date à aligner : le seed est idempotent. |
| `blog.listPublished` (même service que `GET /public/blog-posts`) | 4 articles, ordre 01/12 → 24/11 → 17/11 → 10/11 ; `limit 3` renvoie les 3 plus récents. |
| `npm run test:v1` (backend) | Unitaires 538/542 réussis, 4 ignorés, 0 échec ; bout en bout 13/13 ; code de sortie 0. |
| Web `tsc --noEmit` | OK. |
| Web `vite build` | OK (avertissement habituel sur la taille des chunks). |
| Web `vitest run` | 7 fichiers, 68/68. |
| Mobile `tsc --noEmit` | OK. |
| Mobile `node --test tests/*.mts` | 354/354, dont la navigation publique vers `/actualites`. |

## 3. Classement par état

- **Fait et vérifié** :
  - données et API : seed (4 articles, dates échelonnées) appliqué sur la base V1 et vérifié par le service public ;
  - compilation : types et build Web et Mobile ;
  - tests : suites automatisées ci-dessus.
- **Fait, non vérifié visuellement** :
  - le rendu des pages n'a pas été contrôlé dans un navigateur ni sur un appareil : aucune capture n'a été faite ;
  - cela concerne l'extrait limité à 5 lignes, l'image de repli et l'espacement.
- **Écarts de parité constatés, non modifiés** :
  - le Mobile a une section `MapSection` distincte, entre Coopératives et Marché, alors que le Web intègre la carte à `FarmsSection` ; l'ordre est sinon identique (Hero, Présentation, Exploitations, Produits, Filières, Coopératives, Marché, Investisseurs, Actualités, Services, Sols, Traçabilité, appels à l'action) ;
  - le Mobile termine par trois appels à l'action, le Web par deux.
- **Hors champ / non fait** :
  - aucun déploiement Render ;
  - aucune modification de configuration Supabase ou Render ;
  - aucune écriture en base au-delà du seed autorisé ;
  - le modèle `BlogPost` n'a pas de champ « catégorie » : la rubrique affichée est « Actualité » (Web et Mobile).
- **À noter** : la production (Render) n'utilise pas la base uatx… ; ces actualités ne seront visibles en production qu'après une décision distincte (déploiement ou bascule de base).

## 4. Suite proposée

1. Contrôle visuel des trois écrans (accueil, liste, lecture) sur Web et sur Mobile.
2. Arbitrer l'écart `MapSection` (aligner le Web sur le Mobile ou l'inverse).
3. Si une rubrique ou catégorie éditoriale est voulue : ajouter un champ au modèle, ce qui demande une migration et donc une autorisation distincte.
