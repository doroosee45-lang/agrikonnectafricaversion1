# Cadrage d'activation — push, messagerie et appels audio (V1)

**Date** : 04/12/2026  
**Base** : décisions métier du 04/12/2026 (push, messagerie et appels audio inclus dans la V1)  
**Périmètre de l'autorisation** : cadrage et corrections **locales** uniquement.  
**Rien n'a été activé.** Aucune configuration distante, aucune écriture Supabase ou Render, aucun build EAS, aucune publication Google Play, aucun push ni merge.  
**Phase 2 V1** : ouverte et non validée. A12 et A13 ne sont **pas** exécutées. CA7 reste interdite.

---

## 1. Synthèse

| Sujet | État après ce lot | Reste avant activation réelle |
|---|---|---|
| Push (F-10, AG-18) | Les deux réserves de sécurité sont levées en local : détournement de jeton (F-10, commit a7fe5bd) et course entre enregistrements concurrents (AG-18, commit 7f474b6). | Comptes Firebase et APNs, secrets Render, fichier `google-services.json` dans EAS, essais sur appareils réels (A13). |
| Messagerie | Le signalement des messages et l'archivage des discussions sont disponibles sur Web et Mobile (commit 8d8afdf). | **Deux décisions métier** : blocage d'un interlocuteur par un utilisateur (DEC-A) ; traitement des signalements par la modération (DEC-B). |
| Appels audio | La désynchronisation client/serveur est corrigée (commit 2cf55f6). Fonctions, drapeaux et permissions sont conservés. | Serveur LiveKit, `CALLS_ENABLED=true`, déclarations Play Console, essais sur appareils réels (A13). |
| AG-03 (drapeaux) | Les drapeaux de build sont conservés (`EXPO_PUBLIC_PUSH` et `EXPO_PUBLIC_NATIVE_CALLS` à `true`). La matrice cohérente est établie (§ 3). | Bascule des drapeaux serveur au moment de l'activation, dans l'ordre du § 7. |

---

## 2. Corrections locales réalisées

Chaque correction a fait l'objet d'un commit local distinct, avec la mention `Co-Authored-By`. Aucun commit n'a été poussé.

### 2.1 AG-18 / F-10 — enregistrements push concurrents (commit 7f474b6)

- **RCA.** `enregistrer()` lisait d'abord la ligne `(provider, token)`, puis faisait un `upsert`, sans verrou. Deux requêtes simultanées pour un jeton encore inconnu lisaient chacune « aucune ligne ». La seconde réattribuait alors le jeton à son propre compte, ce qui contournait F-10. La rotation par installation avait la même fenêtre : une installation pouvait se retrouver avec deux jetons actifs.
- **Impact.** Un tiers connaissant un jeton FCM pouvait recevoir les notifications de quelqu'un d'autre : messages, appels entrants.
- **Implémentation.** `backend/src/modules/push/push.service.js` pose deux verrous transactionnels (`pg_advisory_xact_lock`) avant toute lecture :
  1. le premier sur `push:jeton:<fournisseur>:<jeton>` ;
  2. le second sur `push:installation:<fournisseur>:<installation>`.

  L'ordre est toujours le même, ce qui exclut tout interblocage. C'est le motif déjà employé dans `auth.service.js` et `messaging.service.js`. Il couvre les deux chemins, `/me/push-devices` et `/notifications/register-token`.
- **Preuves.**
  - Sans le verrou, le nouveau test e2e reproduit la faille : réponses 201 et 201 (détournement), et deux jetons actifs pour une installation.
  - Avec le verrou : réponses 201 et 409, un seul jeton actif. Le test est répété sur 8 tours et 5 tours.
  - `test:v1` : 589 tests réussis, 1 ignoré, 0 échec (unitaires) ; 59/59 (bout en bout).
  - `npm run check` : OK.

### 2.2 AG-02 — signalement et archivage dans les interfaces (commit 8d8afdf)

- **RCA.** Les routes serveur existaient déjà : `POST /messaging/messages/:id/report` et `POST /messaging/conversations/:id/archive`, toutes deux avec la permission `messages.write`. Les fonctions des clients API existaient aussi. Mais aucun écran ne les appelait.
- **Impact.** Sans moyen de signaler, l'application ne satisfait pas la politique Google Play sur les contenus générés par les utilisateurs, et les abus ne remontent pas.
- **Implémentation.** Les routes et les règles serveur sont inchangées.
  - **Module partagé** `features/messaging/moderation.ts`, en copie identique Web et Mobile, avec un test de parité :
    - motifs codés `[SPAM|HARCELEMENT|FRAUDE|CONTENU|AUTRE]` ;
    - motif de 5 à 500 caractères, comme le serveur l'exige ;
    - « Autre motif » exige une précision.
  - **Web** (`pages/app/Messages.tsx`) :
    - bouton « Signaler » sur les seuls messages reçus ;
    - archivage avec confirmation explicite (la discussion est fermée pour **tous** les participants et ne peut pas être rouverte, conformément au serveur) ;
    - statut Archivée ou Bloquée dans la liste ;
    - bannière à la place de la zone de saisie quand la discussion est fermée ;
    - textes en français et en anglais (`ui.fr.ts`, `ui.en.ts`).
  - **Mobile** :
    - appui long sur une bulle reçue, avec une action d'accessibilité équivalente ;
    - feuille de choix du motif ;
    - bouton d'archivage dans l'en-tête, avec confirmation ;
    - même bannière ;
    - statut affiché dans la liste.
- **Preuves.**
  - Web : `tsc` OK ; Vitest 118/118 au moment du commit, dont 9 tests nouveaux (motif envoyé, envoi unique, confirmation avant archivage, bannière, absence des actions sans `messages.write`) ; `vite build` OK.
  - Mobile : `tsc` OK ; 6 tests nouveaux.

### 2.3 AG-03 — désynchronisation client/serveur des appels (commit 2cf55f6)

- **RCA.**
  1. `GET /calls/config` n'était lu qu'**une fois par session**, sur Web comme sur Mobile. Une coupure réseau ou un serveur Render en démarrage (502/503) à ce moment-là laissait les appels indisponibles jusqu'à la reconnexion suivante, même si le serveur les avait activés.
  2. Sur Mobile, les boutons « appel vocal », « appel vidéo » et « Rappeler » restaient affichés quand le serveur ou le build n'autorisaient aucun appel. Le Web, lui, les masque.
- **Implémentation.** Module `features/calls/configAppels.ts`, en copie identique Web et Mobile :
  - seule une **réponse** du serveur fait foi (`enabled` vrai ou faux, 401, 403 « module coupé ») ;
  - une erreur de transport (statut 0) ou une erreur 5xx déclenche une nouvelle lecture 30 s plus tard ;
  - cette relecture est annulée à la déconnexion.

  Sur Mobile, les boutons d'appel ne s'affichent que si `disponible` est vrai, c'est-à-dire si le serveur ET le build permettent les appels.
- **Non modifié** : drapeaux, permissions, routes, plugins natifs.
- **Preuves.**
  - Web : Vitest 122/122, dont 4 tests nouveaux (relecture après erreur réseau, aucune relance sur 403, annulation à la déconnexion) ; `vite build` OK.
  - Mobile : `tsc` OK ; `node --test tests/*.test.mts` 425/425, dont 4 nouveaux.

---

## 3. Matrice de configuration cohérente (AG-03)

Une fonction n'est **effective** que si toutes les conditions de sa ligne sont réunies. Chaque niveau se dégrade sans plantage : le serveur émet un avertissement au démarrage s'il manque des identifiants, et le client masque l'interface.

| Fonction | Build Mobile (EAS) | Serveur (Render) | Services externes | Contrôle d'exécution |
|---|---|---|---|---|
| Push Android | `EXPO_PUBLIC_PUSH=true` (ou `EXPO_PUBLIC_NATIVE_CALLS=true`) **et** fichier `google-services.json` | `PUSH_ENABLED=true` **et** `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` (ou `FIREBASE_SERVICE_ACCOUNT_PATH`) | Projet Firebase, compte de service | `fcmConfigure()` ; exposé par `GET /calls/config → push.android` |
| Push iOS | idem, plus `GoogleService-Info.plist` | `PUSH_ENABLED=true` plus clé APNs déposée dans Firebase | Clé APNs `.p8` | — |
| Sonnerie VoIP iOS | `EXPO_PUBLIC_IOS_VOIP_READY=true` (raccord PushKit vers CallKit présent) | `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID`, `APNS_ENVIRONMENT` | Compte Apple Developer | `apnsConfigure()` → `push.iosVoip` |
| Appels audio | `EXPO_PUBLIC_NATIVE_CALLS=true` (ajoute les plugins LiveKit, WebRTC et CallKeep), build natif (pas Expo Go) | `CALLS_ENABLED=true` **et** `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` **et** module `appels` non coupé par l'administration | Serveur LiveKit (Cloud ou auto-hébergé) | `evaluerActivation()` → `GET /calls/config → enabled` ; client : `appelsNatifsPossibles()` et `disponible` |
| Sonnerie des appels entrants | Push actif (ligne 1) | Push actif plus appels actifs ; TTL plafonné à 30 s (`TTL_APPEL_MAX_SECONDES`) | — | `habillagePush(APPEL_ENTRANT)` |
| Messagerie, signalement, archivage | — | Toujours active (aucun drapeau) | — | Permission `messages.write` |
| Temps réel | `EXPO_PUBLIC_REALTIME_ENABLED=false` | `REALTIME_ENABLED=false` (DM-5) | — | Sondage : 5 s pour la conversation ouverte (R10), 15 s pour les appels |

**État actuel du dépôt (non modifié, conformément aux limites de l'autorisation) :**

| Fichier | Valeur | Commentaire |
|---|---|---|
| `apps/Mobile/eas.json` (commité) | `EXPO_PUBLIC_PUSH=true`, `EXPO_PUBLIC_NATIVE_CALLS=true` dans les 3 profils | Conforme à la décision : conservé. |
| `render.yaml` | `PUSH_ENABLED="false"`, `CALLS_ENABLED="false"` ; clés FCM, APNs et LiveKit en `sync: false` (à saisir dans Render) | À basculer **au moment de l'activation**, après saisie des secrets (§ 7). Une bascule sans secrets n'active rien : la dégradation est contrôlée, mais l'état devient trompeur. |

La « désynchronisation » relevée en AG-03 est donc un **écart de déploiement attendu** : les builds sont prêts, le serveur est désactivé. Ce n'est pas un défaut de code. Les deux défauts de code qui l'aggravaient sont corrigés (§ 2.3).

---

## 4. Permissions Android — justification

Ce tableau couvre les profils `preview` et `production`, avec `EXPO_PUBLIC_NATIVE_CALLS=true`. Il a été établi par lecture de `app.config.ts:91-115`, du plugin `@config-plugins/react-native-callkeep` et du manifeste de `react-native-callkeep` 4.x. Le mode utilisé est le ConnectionService **géré** (`selfManaged: false`, `features/calls/systemCall.ts`).

| Permission | Origine | Fonction réelle | Déclaration Play Console |
|---|---|---|---|
| `CAMERA` | base | Photos de terrain, pièces jointes | — |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | base | Position des parcelles, partage de position | Formulaire « localisation » si usage en arrière-plan (ce n'est pas le cas) |
| `POST_NOTIFICATIONS` | push | Affichage des notifications (Android 13 et plus), demandée dans `pushDevices.ts` | — |
| `WAKE_LOCK`, `VIBRATE` | push | Réveil en mode Doze, motifs de vibration des canaux | — |
| `USE_FULL_SCREEN_INTENT` | push et appels | Appel entrant en plein écran, téléphone verrouillé | **Oui** : déclaration « appels » (Android 14 et plus) |
| `RECORD_AUDIO` | appels (et notes vocales via `expo-audio`) | Micro pendant l'appel (`assurerMicro()`) et notes vocales | — (finalité indiquée dans la fiche de données) |
| `MODIFY_AUDIO_SETTINGS`, `BLUETOOTH_CONNECT` | appels | Haut-parleur, écouteurs, casque Bluetooth (LiveKit) | — |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_PHONE_CALL` | appels | Service de premier plan pendant l'appel (CallKeep `foregroundService`) | **Oui** : types de service de premier plan « appel téléphonique » et « micro », avec une vidéo de démonstration |
| `READ_PHONE_STATE` | appels (app.config) ; la bibliothèque la limite à l'API 29 | Exigée par CallKeep en mode géré (contrôle du compte téléphonique) | — |
| `READ_PHONE_NUMBERS` | **manifeste de la bibliothèque** (absente de `app.config.ts`) | Remplace `READ_PHONE_STATE` à partir de l'API 30 dans CallKeep | — (à mentionner dans la fiche de données) |
| `CALL_PHONE` | appels et bibliothèque | Exigée par CallKeep en mode géré (enregistrement du `PhoneAccount`) | — |
| `MANAGE_OWN_CALLS` | appels et **manifeste de la bibliothèque** | Utile **uniquement en mode autogéré**. **Non utilisée** en mode géré. | — |

**Constats** (aucun n'a été appliqué : ils modifient le binaire natif, ce qui exige un build et un essai sur appareil) :
- **P-1.** `MANAGE_OWN_CALLS` est sans usage en mode géré. Pour la retirer, il faut l'ajouter à `android.blockedPermissions`, car la retirer de `app.config.ts` ne suffit pas : le manifeste de la bibliothèque la réintroduit. À valider par un build de développement et un appel réel.
- **P-2.** `READ_PHONE_NUMBERS` est ajoutée par la bibliothèque sans figurer dans `app.config.ts`. La liste documentée est donc incomplète. À reporter dans la fiche de données de sécurité.
- **P-3.** Autre option : le mode **autogéré** (`selfManaged: true`). Il garde `MANAGE_OWN_CALLS` et permet de retirer `CALL_PHONE`, `READ_PHONE_STATE` et `READ_PHONE_NUMBERS`, mais il change l'interface d'appel système. C'est un choix technique à arbitrer avec un essai sur appareil. Ce n'est pas une décision métier.

---

## 5. Inventaire des dépendances avant activation réelle

| # | Élément | Où | Statut |
|---|---|---|---|
| D-1 | Projet Firebase et compte de service (FCM v1) | Console Firebase, puis secrets Render `FCM_*` | À créer ou fournir |
| D-2 | `google-services.json` (Android) et `GoogleService-Info.plist` (iOS) | Secrets de fichier EAS (`GOOGLE_SERVICES_JSON`, `GOOGLE_SERVICE_INFO_PLIST`) | À déposer |
| D-3 | Clé APNs `.p8` | Console Firebase (relais iOS), plus secrets Render `APNS_*` pour la VoIP | À fournir |
| D-4 | Serveur LiveKit (URL `wss://`, clé, secret) | Secrets Render `LIVEKIT_*` | À choisir (Cloud ou auto-hébergé) |
| D-5 | Raccord PushKit vers CallKit (iOS) | Code natif iOS, puis `EXPO_PUBLIC_IOS_VOIP_READY=true` | Non prêt : sans lui, aucun jeton VoIP n'est déclaré |
| D-6 | Déclarations Play Console | `USE_FULL_SCREEN_INTENT`, `FOREGROUND_SERVICE_PHONE_CALL` / `MICROPHONE` (vidéo), fiche de données de sécurité (micro, numéros de téléphone, identifiants d'appareil) | À rédiger |
| D-7 | URL d'API du profil `preview` | `apps/Mobile/eas.json` : la modification **externe non commitée** fixe `EXPO_PUBLIC_API_BASE_URL` à `https://onrender.com`, qui n'est pas l'adresse d'un service | **À corriger par son auteur** (AG-28, non touchée) |
| D-8 | Plan Render | `render.yaml` : plan `free` (mise en veille). Un serveur endormi retarde la sonnerie au-delà du TTL de 30 s | À arbitrer avant d'activer les appels |

---

## 6. Points ouverts — décisions demandées

> **Mise à jour du 04/12/2026.** DEC-A (option b : blocage individuel), DEC-B (option b : file `Report`) et DEC-C (mode géré) sont **décidées** par le propriétaire. Voir `docs/CADRAGE_CONSOLIDE_DEC_ABC_V1.md` (version 2 : décisions complémentaires DC-A1 à DC-A10 et DC-B1 à DC-B8 acquises, points R-1 à R-11 ouverts). Le tableau ci-dessous est conservé tel quel pour la traçabilité.

| Réf. | Question | Pourquoi une décision est nécessaire | Options (aucune n'est appliquée) |
|---|---|---|---|
| **DEC-A** | Blocage d'un interlocuteur par un utilisateur | La décision du 04/12 demande le « blocage des interlocuteurs » dans les interfaces, en respectant les règles serveur existantes. Or la seule route existante, `POST /messaging/conversations/:id/block`, exige `messages.moderate` (MODERATOR, ADMIN, SUPER_ADMIN). Elle ne vérifie pas la participation, et elle bloque le fil **pour tous**. Exposer ce bouton aux utilisateurs imposerait de changer une règle serveur. | (a) Garder le blocage réservé à la modération : l'utilisateur signale, puis le modérateur bloque. (b) Créer un blocage **par utilisateur** (nouvelle permission, participation obligatoire, éventuellement liste de blocage). C'est une nouvelle règle métier, à spécifier. (c) Ouvrir la route existante aux participants : déconseillé, car le blocage est global et irréversible. |
| **DEC-B** | Traitement des signalements de messages par la modération | `reportMessage` n'écrit **que** dans le journal d'audit (`message.report`). La file `/admin/reports` (table `Report`) ne les reçoit pas : son énumération `subjectType` ignore `MESSAGE`. Le journal d'audit est réservé à `ADMIN` et `SUPER_ADMIN` (`admin.audit`), donc **un MODERATOR ne voit aucun signalement**. Enfin, aucun écran Web ou Mobile ne consomme la file `/admin/reports` (la page « Rapports V1 » sert aux exports). | (a) Accepter le traitement par le journal d'audit (ADMIN, filtre `action=message.report`). (b) Faire entrer les signalements de messages dans la file `Report` (ajout de `MESSAGE` à l'énumération, migration locale) et créer l'écran de modération. C'est l'implémentation à autoriser, et la migration distante est hors autorisation. |
| DEC-C | Mode CallKeep et `MANAGE_OWN_CALLS` (P-1, P-3) | Choix technique, mais il modifie le binaire et l'expérience d'appel système | À arbitrer après un essai sur appareil |

Tant que DEC-A et DEC-B ne sont pas tranchées, la publication sur Google Play reste exposée à la politique sur les contenus générés par les utilisateurs. Le signalement est désormais présent, mais son traitement n'est pas outillé pour la modération.

---

## 7. Ordre d'activation proposé (à autoriser, non exécuté)

1. Trancher DEC-A, DEC-B et DEC-C ; corriger D-7.
2. Saisir les secrets dans Render (D-1, D-3, D-4) sans changer les drapeaux. Au démarrage, vérifier les avertissements de journal (`push`, `calls`).
3. Passer `PUSH_ENABLED=true`, puis vérifier `GET /calls/config → push.android=true`.
4. Passer `CALLS_ENABLED=true`, puis vérifier `GET /calls/config → enabled=true, reasons=[]`.
5. Faire un build EAS `preview` avec les fichiers Firebase (D-2), puis lancer les essais sur appareils (§ 8, niveau 2).
6. Remplir les déclarations Play Console (D-6) avant toute publication.

**Retour arrière** : `CALLS_ENABLED=false` ou `PUSH_ENABLED=false`. Le client relit la configuration (§ 2.3) et masque les appels. Aucune donnée n'est à migrer.

---

## 8. Tests

**Niveau 1 — réalisés en local (ce lot)**

| Contrôle | Résultat |
|---|---|
| `node --check` (fichiers modifiés), `npm run check` | OK |
| `npm run test:v1` | Unitaires : 589 réussis, 1 ignoré, 0 échec ; bout en bout : 59/59 |
| Web `npx tsc --noEmit`, `npx vitest run`, `npx vite build` | OK ; 122/122 ; OK |
| Mobile `npx tsc --noEmit`, `node --test tests/*.test.mts` | OK ; 425/425 |

**Anomalie antérieure relevée (AG-29, non corrigée, hors lot).** `apps/Mobile/scripts/redirects.test.mjs` échoue sur 21 des 29 tests. Sa grille attend encore les anciennes routes (`/admin/dashboard`, `/farmer`), alors que le code renvoie `/super-admin/dashboard` et `/farmer/dashboard`. Aucun fichier de ce lot n'y touche. Il faut mettre la grille à jour, après avoir confirmé que les destinations actuelles sont bien celles voulues.

**Niveau 2 — à exécuter avant activation (A13 non exécutée, non déclarée)**
- Réception push application fermée, en arrière-plan et au premier plan (Android 13 et 14 ; iOS).
- Appel entrant sur téléphone verrouillé (plein écran), décroché et raccroché depuis l'interface système, micro refusé puis accordé, Bluetooth.
- Changement de compte sur le même téléphone : le jeton passe au nouveau compte (F-10). Deux comptes et un même jeton : 409.
- Signalement et archivage de bout en bout sur l'API de pré-production. Contrôle du journal `message.report` côté ADMIN.
- Coupure réseau au lancement, puis retour : les appels redeviennent disponibles en 30 s au plus.

---

## 9. État Git

- Branche `main`, 14 commits locaux d'avance sur `origin/main`, **non poussés**. Ce lot en ajoute trois :

  | Commit | Lot |
  |---|---|
  | `7f474b6` | AG-18 / F-10 |
  | `8d8afdf` | AG-02 |
  | `2cf55f6` | AG-03 |

- Non touchés :
  - `apps/Mobile/eas.json` (modification externe, AG-28) ;
  - les 279 suppressions de l'ancien backup Mobile ;
  - les fichiers `.metro-cache`.
- Le présent document n'est pas commité, comme les précédents rapports d'audit.
