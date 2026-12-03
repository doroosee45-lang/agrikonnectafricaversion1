# Rapport — Pages publiques « Filières » et « Opportunités V1 → V10 » (Web + Mobile)

Date : 2026-12-02 · Branche : `main` · Périmètre : V1 (Bloc 1). Aucune route privée ajoutée, aucun appel API ajouté.

## 1. Ce qui a été fait

### 1.1 Routes publiques

| Parcours | Web | Mobile |
|---|---|---|
| Vue d'ensemble des filières | `/public/filieres` | `/filieres` |
| Lecture d'une filière | `/public/filieres/:slug` | `/filieres/:slug` |
| Opportunités et feuille de route | `/public/opportunites` (ancres `#producteurs`, `#acheteurs`, `#transporteurs`, `#universites`, `#partenaires`) | `/opportunites?profil=…` (profil affiché en premier et encadré) |

- **Slugs** : `vegetales`, `elevage`, `aquaculture`, `perennes-transformation`. Un slug inconnu renvoie vers la vue d'ensemble (Web) ou affiche un état vide (Mobile).
- **Préfixe des routes** : le Mobile suit sa convention existante, sans préfixe `/public` (comme `/actualites`, `/farmers`).
- **Défilement** : sur le Mobile, le paramètre `?profil=` remplace l'ancre Web. Expo Router ne fait pas défiler vers une ancre.

### 1.2 Branchement depuis l'accueil (Web + Mobile)
- **« Explorer »** (section Filières) ouvre la page de lecture de la filière.
  - **Remplacement d'une carte** : la 4e carte affichait « Apiculture ». Elle est remplacée par « Filières pérennes et transformation », conformément à la demande ; l'apiculture n'avait aucune page correspondante.
  - **Textes des cartes** : ils viennent désormais du contenu des filières. L'ancien texte « Suivi des animaux, déclarations de production » promettait un suivi du cheptel que la V1 n'offre pas.
  - **Image de la carte Aquaculture** : elle montrait du riz ; c'est désormais une vue aérienne avec cours d'eau.
- **« Commencer »** (section Opportunités) ouvre le profil correspondant : Vendre → Producteurs, Acheter → Acheteurs, Transport → Transporteurs. Ces boutons menaient jusqu'ici à l'inscription.

### 1.3 Page de lecture d'une filière
1. **Hero officiel** : `HeroCarousel` sur le Web, `PageHeader` sur le Mobile. Il porte le sur-titre « Filière agricole », le titre, le sous-titre et le bouton « ← Retour à l'accueil ».
2. **Présentation** de la filière et **enjeux** en Afrique centrale / RDC.
3. **« Ce que la plateforme apporte dès la V1 »** :
   - parcelles `PLT-CD-…`, suivi des cycles, lots `LOT-CD-…`, coopératives avec consentement, messagerie et appels, profil public ;
   - un encadré **« Pas encore en V1 »** signale franchement ce qui manque (voir §3).
4. **Fiches pratiques** :
   - Végétal : manioc, maïs, riz, haricot, arachide, tomate ;
   - Élevage : bovins, caprins, volaille ;
   - Aquaculture : tilapia, clarias ;
   - Pérennes : cacao, café robusta, palmier à huile, bananier et plantain.
   - Chaque fiche porte le bouton **« Créer mon exploitation dans cette filière »** vers `/auth/register` (route d'inscription existante ; `/register` n'existe pas).
5. **Navigation** vers les 3 autres filières, lien « ← Toutes les filières », puis le **pied de page public** (`AppLayout` sur le Web, `PublicShell` sur le Mobile).

### 1.4 Opportunités
1. **Hero officiel** : « Écosystème & opportunités » et « Toutes les opportunités d'AgriKonnect Africa », avec retour à l'accueil.
2. **5 profils d'acteurs**. Chaque profil présente ce qui est **« Disponible aujourd'hui (V1) »** et ce qui vient **« Avec les prochaines versions »**.
3. **Feuille de route V1 → V10** en 10 cartes : la **V1 est mise en avant** (fond vert forêt, badge « Disponible maintenant »), les autres versions portent le badge « Évolution prévue ». Le contenu correspond à la demande et à la charte d'architecture :
   - V2 : marketplace, transport et Académia ;
   - V3, V4, V8 : Bloc 2 ;
   - V5, V6, V7 : extensions du Bloc 1 ;
   - V9, V10 : Bloc 3.
4. **Appel à l'action final** « Créer mon compte gratuitement », puis pied de page public.

### 1.5 Parité Web ↔ Mobile
- **Contenu** : tout le contenu éditorial, en français et en anglais, tient dans **un seul fichier** `src/lib/contenu-public.ts`, **identique octet par octet** sur le Web et le Mobile.
- **Nouveau test Mobile** `tests/contenu-public-parite.test.mts` :
  - il vérifie que les deux fichiers sont identiques ;
  - il vérifie la présence des 4 filières, des 5 profils et des 10 versions, avec V1 seule disponible et aucun texte vide.
- **Images** : mêmes visuels, associés par clé sur chaque plateforme. Exception : le Mobile n'a pas de visuel « palmier » et utilise le visuel cacao.
- **Liens morts** : sur le Web, chaque nouveau lien vise une route déclarée ; le test `perimetre-v1` vérifie ce point à chaque exécution de `vitest`.

## 2. Exactitude du contenu (règles appliquées)
- **Repères des fiches végétales et pérennes** : ils reprennent **uniquement** le référentiel Cultures de la V1 (`backend/prisma/seed.js` : cycle indicatif, pH, besoin en eau, textures, rotations). La page le signale : « à adapter aux conditions locales avec un agronome ».
- **Élevage et aquaculture** : **aucun chiffre inventé**, uniquement des bonnes pratiques générales.
- **Promesses V1** : rien n'est présenté comme disponible en V1 sans correspondre au code.
  - Les acheteurs et les transporteurs n'ont pas de rôle dédié en V1. Leur colonne « aujourd'hui » se limite donc à ce qui est public : annuaire, fiches, carte, formulaire de contact, codes de lot.
  - Le compte « Entreprise agricole » est un compte producteur.
  - Académia : seules ses fondations existent en V1, sans activation.

## 3. Limites signalées sur les pages
- **Référentiel V1** : il ne contient que des **cultures végétales** (10 cultures). Le suivi du cheptel et des bassins n'existe pas encore ; les pages Élevage et Aquaculture le disent.
- **Pérennes et transformation** : le suivi des étapes de transformation et la certification d'origine ne sont pas en V1. La page les renvoie aux V2 et V9.

## 4. Preuves

| Vérification | Résultat |
|---|---|
| Web `tsc --noEmit` | OK |
| Web `vite build` | OK |
| Web `vitest` | **Non exécuté** : les processus de test ne démarrent pas (« Timeout waiting for worker to respond »), y compris en mode `threads` avec un seul processus. Moins de 400 Mo de RAM libre (serveurs de développement backend, Vite et Expo actifs, `npm ci` en cours). |
| Mobile `tsc --noEmit` | OK |
| Mobile `node --test` | 356/356 (dont 2 nouveaux tests de parité) |
| `npm run test:v1` | Unitaires 540/544 (4 ignorés, 0 échec). **Bout en bout 0/13, non concluant** : la base PostgreSQL embarquée des tests est injoignable (« Can't reach database server at 127.0.0.1:… »), faute de mémoire. Le backend n'est pas modifié par cette mission. |

## 5. Classement par état
- **Fait et vérifié** : contenu, parité et compilation sur les deux plateformes, build Web, tests Mobile.
- **Fait, non vérifié** :
  - lien mort : vérification refaite hors vitest par un script reproduisant la règle de `perimetre-v1` ; 305 liens contrôlés, nouveaux liens tous valides ;
  - aucun contrôle visuel dans un navigateur ni sur un appareil ;
  - le test Web anti-liens morts (`perimetre-v1`) n'a pas pu s'exécuter, faute de mémoire.
- **Hors champ** : aucun déploiement, aucune écriture en base, aucune configuration modifiée.
