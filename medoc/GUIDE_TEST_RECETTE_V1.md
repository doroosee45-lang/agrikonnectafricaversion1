# Guide de recette V1 — comptes pilotes RDC

Ce guide sert à tester chaque espace de rôle de la V1, de bout en bout, sur le Web et le Mobile. Il s'appuie sur la base V1 (projet Supabase `uatxmb…`) et sur `main` (tag `v1.0.0-stable`).

## 1. Créer ou retirer les comptes pilotes

Le script est **distinct du seed de production**. Il ne touche qu'aux 7 adresses listées ci-dessous.

```bash
cd backend
node scripts/seed-v1-pilote-rdc.mjs              # simulation : affiche la cible et le plan, n'écrit rien
node scripts/seed-v1-pilote-rdc.mjs --appliquer  # crée les comptes absents et leurs données
node scripts/seed-v1-pilote-rdc.mjs --appliquer --nouveaux-mots-de-passe   # régénère les mots de passe
node scripts/seed-v1-pilote-rdc.mjs --purger --appliquer                   # retire tout le jeu pilote
```

- **Mots de passe.** Ils sont générés aléatoirement (16 caractères) et écrits **uniquement** dans `backend/tmp/comptes-recette-v1.local.txt`. Ce fichier est ignoré par git. Les mots de passe n'apparaissent ni dans le dépôt, ni dans ce guide, ni dans la console. Transmets-les aux testeurs par un canal privé.
- **Pas d'e-mail envoyé.** Les adresses sont créées déjà confirmées.
- **Données réalistes.** Exploitations, parcelles et récoltes sont créées par les vrais services : codes `PLT-CD-…` et `LOT-CD-2026-…`, surfaces calculées depuis les polygones, audit et événements `domain_events`.
- **Prérequis.** Les référentiels doivent être présents (`npm run seed`, déjà fait sur la base V1).

## 2. Comptes et parcours à tester

| Rôle | Adresse | Espace d'arrivée (profil complet) | Données présentes |
|---|---|---|---|
| `SUPER_ADMIN` | `superadmin@agrikonnect.africa` | `/admin/dashboard` | Accès complet à l'administration |
| `ADMIN` | `admin@agrikonnect.africa` | `/admin/dashboard` | Administration, sans la gouvernance Super Admin |
| `FARMER` | `producteur.bandundu@agrikonnect.africa` | `/farmer` | Ferme Mukendi à Kikwit (Kwilu), 2 parcelles `PLT-CD-…`, 2 récoltes `LOT-CD-2026-…` (manioc 4 200 kg, maïs 1 650 kg) |
| `COOPERATIVE_ADMIN` | `coop.kinshasa@agrikonnect.africa` | `/organization` | Coopérative Agricole de Kinshasa (CAK), active, 2 membres actifs |
| `COOPERATIVE_MEMBER` | `membre.coop@agrikonnect.africa` | `/organization` | Champ Nsimba à Maluku, 1 parcelle, adhésion active à la CAK |
| `AGRICULTURAL_COMPANY` | `entreprise@agrikonnect.africa` | `/organization` | AgroKwilu SARL (Kwilu, USD), sans exploitation |
| `AGRONOMIST` | `agronome@agrikonnect.africa` | `/app` sur le Web, `/espace` sur le Mobile | Profil, vérification et messagerie (pas d'accès aux exploitations en V1) |

Le compte `membre.coop@…` n'était pas dans la liste initiale. Il a été ajouté pour couvrir le rôle `COOPERATIVE_MEMBER`.

Tant que le profil est incomplet, l'application ouvre d'abord la page de profil pour le compléter, puis l'espace indiqué.

### Points de contrôle par parcours

1. **Connexion et déconnexion.** Chaque compte arrive sur son espace. Le menu ne propose que des pages V1 et aucune entrée vide.
2. **Producteur.**
   - Fiche parcelle : code `PLT-CD-…`, surface, statut, culture courante, analyses de sol.
   - Liste des récoltes : colonne ou mention « Code de lot » `LOT-CD-2026-…`.
   - Créer une parcelle (polygone) : la surface est calculée et un nouveau code est attribué.
3. **Coopérative.** La vue d'ensemble de l'organisation, la liste des membres (2 actifs) et la synthèse de production des membres consentants.
4. **Administration.**
   - Utilisateurs (7 comptes pilotes), exploitations, parcelles, productions.
   - Journal d'audit (créations `farm.create`, `plot.create`, `production.create`) et supervision (3 tâches V1).
5. **Isolation.** Avec `membre.coop@…`, l'adresse d'une parcelle de `producteur.bandundu@…` doit répondre « introuvable ».
6. **Parité.** Le même compte voit les mêmes champs, statuts et codes sur le Web et sur le Mobile.

Le `SUPER_ADMIN` doit activer la double authentification (Profil → Sécurité) avant toute action de gouvernance : attribution de rôles, paramètres de sécurité, maintenance. Sans MFA, la consultation reste possible.

## 3. Environnements

| Composant | Adresse | État constaté le 01/12/2026 |
|---|---|---|
| API (Render) | `https://agrikonnect-api.onrender.com/api/v1` | En ligne, mais **ancienne version** : `/api/v1/integration` y renvoie 404. Il faut redéployer depuis `main` et vérifier que sa `DATABASE_URL` vise la base V1 `uatxmb…` |
| Web (Render) | `https://agrikonnectweb.onrender.com` | En ligne (HTTP 200). À redéployer depuis `main` avec l'API |
| Local | API `http://localhost:4000`, Web `npm run dev` (apps/web) | À jour avec la V1 |

## 4. Application mobile partageable

`expo-updates` n'est pas installé : `eas update` n'est **pas** utilisable. Il faut un build `preview` (APK Android en distribution interne, installable par lien).

```bash
cd apps/Mobile
npx eas-cli@latest login                                   # compte Expo de l'organisation « omedevs-team »
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_BASE_URL \
  --value https://agrikonnect-api.onrender.com/api/v1 --visibility plaintext   # une seule fois
npx eas-cli@latest build --profile preview --platform android
```

À la fin du build, EAS affiche un lien et un QR code d'installation à partager aux testeurs (Android). Sur iOS, la distribution interne exige d'enregistrer les appareils (`eas device:create`).

Sans `EXPO_PUBLIC_API_BASE_URL`, l'application vise `http://localhost:4000/api/v1`, et le téléphone ne peut pas joindre l'API. La variable doit donc être définie dans l'environnement EAS `preview` avant le build. L'URL ne doit pointer vers l'API Render qu'**après** son redéploiement depuis `main`.
