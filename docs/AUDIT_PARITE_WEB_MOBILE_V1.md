# Audit de parité Web ↔ Mobile — V1

Date : 2026-11-26 · Branche : `feature/push-fcm` (base `0676118`, corrections **non committées**) · Référence fonctionnelle : le Web.
Périmètre des corrections : `apps/Mobile` uniquement (aucune modification Web ni Backend).

> **Statut global : NON VALIDÉ.** Toutes les corrections sont vérifiées par des tests automatisés et par la construction du bundle Android. **Aucune n'a encore été exécutée sur un téléphone.** La V1 ne doit pas être déclarée validée avant les scénarios du §8.

## 1. Statuts utilisés

| Statut | Signification |
|---|---|
| `COMPLIANT` | Vérifié par des preuves suffisantes dans tout son périmètre (y compris sur appareil si le périmètre l'exige) |
| `COMPLIANT — AUTOMATED` | Tests automatisés réussis ; validation fonctionnelle sur appareil **non réalisée** |
| `UNVERIFIED — DEVICE` | Le fonctionnement réel exige une validation sur téléphone, non faite |
| `PARTIAL` | Partiellement implémenté, ou dépendance non résolue |
| `BROKEN` | Défectueux |
| `MISSING` | Absent |
| `NOT_APPLICABLE` | Hors V1 (module V2) |

## 2. Preuves exécutées

| Code | Preuve | Ce qui est prouvé — et ce qui ne l'est pas |
|---|---|---|
| T-NAV | `tests/space-nav-parity.test.mts` | Chaque entrée de la barre latérale Web (4 espaces) est dans le menu Mobile et mène à un écran Mobile existant. **Pas** le rendu du menu. |
| T-DASH | `tests/dashboard-parity.test.mts` | Chaque appel API V1 d'un tableau de bord Web est présent dans l'écran Mobile équivalent (analyse statique). **Pas** les valeurs affichées ni le rendu. |
| T-ROLE | `tests/role-routing-parity.test.mts` | Décision d'atterrissage Mobile = Web pour les 25 rôles (avec et sans `admin.dashboard`, identité complète ou non, suspendu, e-mail non vérifié). |
| T-DEST | `tests/role-destinations-exist.test.mts` | Aucun rôle n'est dirigé vers un écran Mobile inexistant. |
| T-OFF | `tests/offline-writes.test.mts` | Logique **pure** de la file : classement des erreurs (statut + code serveur), FIFO, délais, minuterie, garde de conflit, fusion des modifications, éléments en attente par liste. **Pas** la persistance réelle, le réseau réel, ni le serveur. |
| TSC | `npx tsc --noEmit` | Typage de toute l'application Mobile. |
| BUNDLE | `npx expo export --platform android` | Le code JavaScript se construit pour Android (résolution de tous les imports par Metro). |
| BUILD | EAS `9b40f2ed` (profil `preview`) | L'APK se construit et contient le code corrigé (§7). **Pas** son fonctionnement. |

## 3. Revue finale du diff (`apps/Mobile`)

Diff relu fichier par fichier. Anomalies que les tests ne détectaient pas, toutes **corrigées** :

| # | Problème trouvé | Conséquence | Correction |
|---|---|---|---|
| R1 | Modifications de la file non sérialisées : lecture, `await`, puis écriture | Un ajout hors ligne pendant un rejeu pouvait être écrasé (**perte de saisie**) ou un élément déjà envoyé réinséré | Toutes les modifications passent par une file d'exécution unique (`modifier`) ; la mémoire n'est mise à jour qu'après la persistance |
| R2 | Deux modifications hors ligne successives du même enregistrement | La seconde était vue en conflit avec la première (**faux conflit**) | Fusion en une seule écriture si la première n'a jamais été tentée (nouvelle clé d'idempotence) ; sinon la garde attend la valeur de la précédente |
| R3 | Réponse perdue (le serveur a appliqué la modification, le téléphone n'a pas reçu la réponse) | Faux conflit au rejeu | Pas de conflit si la valeur serveur est déjà celle envoyée |
| R4 | Tout 409 était réessayé | Un vrai conflit métier (`CONFLICT`) était réessayé indéfiniment | Le code machine du serveur est lu : seul `IDEMPOTENCY_REQUEST_IN_PROGRESS` est réessayé |
| R5 | 401 classé « refus définitif » | Saisie bloquée après une session expirée | 401 réessayé (le client HTTP renouvelle déjà la session) |
| R6 | Une erreur serveur (5xx) arrêtait tout le rejeu | Une écriture en échec bloquait toutes les suivantes | Seuls le réseau coupé et le 429 arrêtent le rejeu ; aucune écriture ne dépend d'une autre |
| R7 | Aucun nouvel essai programmé | Après un 5xx, réseau présent, pas de nouvel essai avant le prochain changement de réseau ou retour au premier plan | Minuterie programmée sur le prochain essai |
| R8 | Demande de rejeu ignorée si un rejeu était en cours | « Écraser » pouvait rester sans effet jusqu'au déclenchement suivant | La demande relance un tour à la fin du rejeu en cours |
| R9 | Rejeu sur un instantané | Une écriture « abandonnée » pendant le rejeu pouvait encore partir | L'écriture est relue juste avant l'envoi |
| R10 | La déconnexion vide la file sans prévenir | **Perte silencieuse** des saisies non envoyées | Dernier essai d'envoi, puis confirmation explicite s'il en reste |
| R11 | Même clé de cache pour les membres, deux tailles de page (30 et 50) | Comptages incohérents entre les écrans | Même requête (50) des deux côtés |

Ajout de contrat côté client : `RequestError.code` lit le champ `code` que le Backend renvoie déjà (`errorHandler.js`). C'est un ajout pur : aucun champ n'est retiré.

Vérifications de non-régression faites à la lecture du diff :

- **Aucun fichier natif ni de configuration modifié** : `app.json`, `app.config.ts`, `eas.json`, Android, Firebase, LiveKit, CallKeep, permissions et clavier restent inchangés.
- **Messagerie** : la file SQLite et l'OfflineSyncEngine sont inchangés ; seul l'appel existant à `rejouerEcritures` y est conservé.
- **Connexion des fonctions aux API** :
  - les tableaux de bord appellent les API réelles (T-DASH) ;
  - les écritures passent par `api.post` et `api.patch` avec `Idempotency-Key` ;
  - les créations sont dédoublonnées par le serveur (`idempotenceTransactionnelle` sur `farms.create`, `plots.create`, `productions.create`).

## 4. Rôles et espaces

| Rôle(s) | Espace Web | Espace Mobile | Statut |
|---|---|---|---|
| SUPER_ADMIN, ADMIN, MODERATOR (avec `admin.dashboard`) | `/admin/dashboard` | `/admin/dashboard` | COMPLIANT — AUTOMATED |
| MODERATOR sans `admin.dashboard` | écran sûr | `/profil` | COMPLIANT — AUTOMATED |
| FARMER | `/farmer` | `/farmer` | COMPLIANT — AUTOMATED |
| COOPERATIVE_ADMIN, COOPERATIVE_MEMBER, AGRICULTURAL_COMPANY | `/organization` | `/organization` | COMPLIANT — AUTOMATED |
| BUYER, SUPPLIER, TRANSPORTER, AGRONOMIST, LAB_PARTNER, INVESTOR, SUPPORT_AGENT, API_CLIENT, PUBLIC_USER | `/app` | `/profil` (équivalent) | COMPLIANT — AUTOMATED |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, rôles académiques | écran sûr | `/profil` | COMPLIANT — AUTOMATED |

Les droits restent appliqués par le serveur. Aucun rôle n'a été créé et le RBAC n'a pas été modifié.

## 5. Matrice de conformité révisée

| Rôle | Module / fonction | Écart initial | Correction | Prio. | Statut initial | Statut final | Appareil |
|---|---|---|---|---|---|---|---|
| Tous | Atterrissage après connexion | PUBLIC_USER → `/notifications` au lieu du tableau de bord | → `/profil` | P1 | PARTIAL | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| INVESTOR | Profil / Paramètres | `/investment/*` inexistant (écran introuvable) | → `/profil`, `/settings` | P1 | BROKEN | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| Tous | Menu d'espace | — (passage 1) | — | — | — | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| Admin | Tableau de bord | Lien vers le module V2 marketplace, **identique au Web** | Aucune (Web = référence) | P3 | — | COMPLIANT — AUTOMATED (parité) + anomalie Web | UNVERIFIED — DEVICE |
| Admin | Modules du menu | — | — | — | — | COMPLIANT — AUTOMATED (navigation) | UNVERIFIED — DEVICE |
| Producteur | Tableau de bord — indicateurs | — (passage 1) | — | — | — | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| Producteur | Tableau de bord — récoltes récentes | Absente | Carte « Récoltes » | P2 | MISSING | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| Producteur | Exploitation — création hors ligne et affichage en attente | Saisie invisible dans la liste | Bloc « En attente d'envoi » | P1 | PARTIAL | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Producteur | Parcelle d'une exploitation créée hors ligne | Impossible : l'exploitation n'a pas d'identifiant serveur | Avis explicite ; création possible après l'envoi | P1 | PARTIAL | **PARTIAL** (dépendance non résolue) | UNVERIFIED — DEVICE |
| Producteur | Récolte — déclaration hors ligne | Saisie invisible dans la liste | Bloc « En attente d'envoi » | P1 | PARTIAL | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Producteur | Récolte sur une exploitation ou parcelle créée hors ligne | Même dépendance que ci-dessus | Les choix proposés sont les exploitations du serveur | P1 | PARTIAL | **PARTIAL** | UNVERIFIED — DEVICE |
| Producteur | Analyses de sol — saisie | En ligne uniquement | Non traité | P3 | PARTIAL | **PARTIAL** | — |
| Producteur | Profil — modification hors ligne | Impossible | PATCH `/me` en file + garde de conflit | P1 | MISSING | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Producteur / Organisation | Dépôt KYC | En ligne uniquement | Non traité | P3 | PARTIAL | **PARTIAL** | — |
| Organisation | Tableau de bord | Indicateurs coopérative absents | Mêmes appels que le Web ; V2 exclu | P1 | PARTIAL | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE (valeurs à comparer au Web) |
| Organisation | Écran Coopérative — compteurs | Champs inexistants dans la réponse API → toujours 0 | Comptage sur les membres chargés | P2 | BROKEN | COMPLIANT — AUTOMATED (typage) | UNVERIFIED — DEVICE |
| Organisation | Membres, invitations, import, réseau, productions | — | — | — | — | COMPLIANT — AUTOMATED (navigation) | UNVERIFIED — DEVICE |
| Organisation | Profil et paramètres — modification hors ligne | Impossible | PATCH `/organizations/:id` en file + garde de conflit | P1 | MISSING | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Professionnels | Tableau de bord du compte (`/profil`) | Indicateurs d'activité absents | Conversations, notifications, vérifications | P1 | PARTIAL | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| Professionnels | Commandes / marketplace | Module V2 | — | — | NOT_APPLICABLE | NOT_APPLICABLE | — |
| Professionnels | Profil professionnel — modification hors ligne | Impossible | PATCH `/me` en file + garde | P2 | MISSING | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Tous | Préférences personnelles (langue, compte) hors ligne | En ligne uniquement | Non traité | P3 | PARTIAL | **PARTIAL** | — |
| Tous | Persistance de la file après fermeture forcée | — | Stockage `expo-sqlite/kv-store` ; « enregistré » affiché seulement après persistance | P1 | — | UNVERIFIED — DEVICE | UNVERIFIED — DEVICE |
| Tous | Reprise au redémarrage et à la reconnexion | — | Rejeu au démarrage, au réseau, au premier plan, sur minuterie | P1 | PARTIAL | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Tous | Dédoublonnage des créations rejouées | — | Même `Idempotency-Key` conservée ; dédoublonnage serveur (24 h) | P1 | — | COMPLIANT — AUTOMATED (client) | UNVERIFIED — DEVICE (bout en bout) |
| Tous | Erreurs temporaires / définitives | 409 et 401 mal classés ; file bloquée par un 5xx | R4 à R7 | P1 | BROKEN | COMPLIANT — AUTOMATED | UNVERIFIED — DEVICE |
| Tous | Conflits : « Écraser » / « Abandonner » | Pas de choix | Bandeau + garde de conflit | P1 | MISSING | COMPLIANT — AUTOMATED (logique) | UNVERIFIED — DEVICE |
| Tous | Déconnexion avec saisies non envoyées | Perte silencieuse | Avertissement + confirmation | P1 | BROKEN | COMPLIANT — AUTOMATED (typage) | UNVERIFIED — DEVICE |
| Tous | Messagerie hors ligne | — (inchangée) | — | — | — | Inchangé | UNVERIFIED — DEVICE |

**Aucune ligne n'est `COMPLIANT` au sens strict** : aucune validation sur appareil n'a eu lieu.

## 6. Anomalies Web / Backend (non corrigées, hors périmètre)

- **Web — INVESTOR** : le routage de profil (`apps/web/src/lib/redirects.ts`, l. 168) renvoie `/investment/profile`, page absente du Web (lien mort).
- **Web — tableau de bord Admin** : lien vers `/admin/marketplace` (module V2).
- **Backend — `PATCH /organizations/:id`** : aucun contrôle de concurrence (`If-Match` ou `version`). Deux administrateurs peuvent s'écraser. Le Web n'est pas protégé ; le Mobile l'est côté client seulement.
- **Backend — `GET /me`** : pas de champ `updatedAt`. La garde Mobile compare donc les valeurs des champs.
- **Backend — expiration des clés d'idempotence à 24 h.** Un téléphone resté hors ligne plus de 24 h après une réponse perdue pourrait créer un doublon au rejeu.

## 7. Résultats réellement exécutés

| Vérification | Résultat |
|---|---|
| `tsc --noEmit` | ✔ 0 erreur |
| Suite de tests Mobile (`node --test tests/*.test.mts`) | ✔ **205 / 205** réussis, 0 échec, 0 ignoré (32 suites) |
| — dont T-ROLE | 76 / 76 |
| — dont T-DEST | 25 / 25 |
| — dont T-DASH | 3 / 3 |
| — dont T-OFF | 18 / 18 |
| Bundle Android (`expo export`) | ✔ construit (10 Mo de bytecode Hermes) |
| Build EAS `9b40f2ed` (`preview`, APK) | ✔ FINISHED — base `0676118` + corrections non committées ; APK sha256 `4f590840…69ef15` |
| Contenu de l'APK | ✔ le bundle contient des chaînes propres aux corrections (`IDEMPOTENCY_REQUEST_IN_PROGRESS`, « En attente d’envoi », « modifié ailleurs entre-temps », « Se déconnecter quand même », `withPlotsConsent`) ; manifeste `com.agrikonnect.africa`, `POST_NOTIFICATIONS`, `RECORD_AUDIO`, service Firebase Messaging ; ressources Firebase compilées (`google_app_id`, `gcm_defaultSenderId`) |
| Tests sur appareil | **non exécutés** (impossible dans cet environnement) |

## 8. Scénarios à exécuter sur téléphone (APK `9b40f2ed`)

Pré-requis : un compte de chaque famille de rôles, le Web ouvert à côté pour comparer.

**A. Création hors ligne et synchronisation**
1. Mode avion → créer une exploitation « Test A » → message « Enregistré sur le téléphone » → la liste Exploitations montre « Test A » dans « En attente d'envoi » ; le bandeau indique 1 envoi en attente.
2. Toujours hors ligne → Nouvelle parcelle : l'avis indique que « Test A » est en attente ; la parcelle n'est proposée que sur une exploitation déjà connue du serveur. *(Limite connue : PARTIAL.)*
3. Déclarer une récolte sur une exploitation existante → elle apparaît « En attente d'envoi » dans Récoltes.
4. Réseau rétabli → en quelques secondes, les blocs « En attente » disparaissent, les listes affichent les éléments et le bandeau disparaît. Sur le Web : chaque élément existe **une seule fois**.
5. Créer ensuite la parcelle sur « Test A » (désormais envoyée) → succès.

**B. Persistance et redémarrage**
6. Mode avion → créer une exploitation → **forcer l'arrêt** de l'application (paramètres Android) → rouvrir : l'élément est toujours en attente.
7. Rétablir le réseau sans toucher l'application → envoi automatique. Rouvrir l'application après une fermeture forcée **réseau présent** → envoi au démarrage.

**C. Dédoublonnage**
8. Réseau très faible (ou mode avion activé juste après « Créer ») → réseau rétabli → vérifier sur le Web qu'il n'y a pas de doublon.
9. Toucher plusieurs fois « Synchroniser » dans le bandeau pendant un envoi → aucun doublon.

**D. Erreurs**
10. Hors ligne, déclarer une récolte invalide (quantité 0 ou date future si le serveur la refuse) → au retour du réseau : « refusé par le serveur » avec le message ; « Retirer les refusés » la supprime.
11. Pendant un envoi, couper le réseau → l'élément reste en attente, puis part au retour du réseau.

**E. Conflits**
12. Téléphone hors ligne → modifier le nom du profil de l'organisation → sur le Web, modifier **le même champ** → réseau rétabli → le bandeau signale 1 conflit → « Abandonner » : la valeur du Web est conservée.
13. Même scénario → « Écraser (conflits) » : la valeur du téléphone remplace celle du Web.
14. Téléphone hors ligne → modifier son profil deux fois de suite → réseau → **aucun conflit**, la dernière valeur est enregistrée.
15. Téléphone hors ligne → modifier le profil → sur le Web, modifier **un autre champ** → réseau → aucun conflit ; les deux modifications sont conservées.

**F. Déconnexion**
16. Hors ligne, créer une exploitation → Paramètres → Se déconnecter → l'avertissement « 1 saisie… » apparaît → Annuler : la saisie est conservée.

**G. Rôles et tableaux de bord**
17. Connexion avec chaque rôle : admin, producteur, coopérative, entreprise agricole, professionnel (acheteur, agronome), PUBLIC_USER, INVESTOR → atterrissage conforme au §4, le menu « Menu » liste les mêmes entrées que la barre latérale Web, et aucun écran « introuvable ».
18. Coopérative avec des membres consentants : membres, % de consentement, surface et volumes **identiques** au tableau de bord Web.
19. `/profil` d'un professionnel : nombre de conversations et de non-lus, notifications non lues, vérifications identiques au Web.
20. Producteur : la carte « Récoltes » montre les 4 dernières récoltes du Web.

**H. Non-régression**
21. Notifications push (permission, réception), appel audio entrant et sortant, messagerie hors ligne (message envoyé au retour du réseau), saisie au clavier dans une conversation.

## 9. Risques résiduels

- **Rien n'est validé sur appareil** (§8).
- **Dépendance exploitation → parcelle / récolte hors ligne** non résolue : il faudrait un identifiant fourni par le client, donc le Backend.
- **Garde de conflit côté client uniquement.** Une fenêtre courte subsiste entre la relecture et l'envoi ; seul un contrôle serveur (`If-Match`) la fermerait. « Écraser » remplace volontairement la valeur serveur des champs envoyés.
- **Normalisation serveur** (par exemple un téléphone reformaté) : peut produire un faux conflit dans les cas R2/R3. Il n'y a jamais de perte : l'utilisateur choisit.
- **Clés d'idempotence expirées après 24 h** (§6).
- **Écritures non couvertes** : analyses de sol, dépôt KYC, préférences personnelles.
- **Multi-organisations** : le sélecteur d'organisation active du Web n'est pas repris.
- **Archive de build** : l'APK est construite depuis l'arbre de travail **non committé**. L'archive envoyée à EAS contient donc aussi les fichiers non committés de l'autre contributeur (`apps/web`, `tr.md`, `app.json` racine). Ils n'interviennent pas dans l'application Mobile, mais ils ont transité par EAS, comme lors des builds précédents.
