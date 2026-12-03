# Guide de recette V1 — Sonneries push et appels entrants (Android / iOS)

Date : 2026-12-03 · Périmètre : V1, application mobile Expo SDK 58.1 et backend.

Ce guide décrit comment fournir le fichier Firebase aux builds EAS, puis comment vérifier sur un vrai téléphone que les messages sonnent et que les appels réveillent un téléphone verrouillé.

## 1. Ce qui a été configuré

| Usage | Canal Android | Réglages du canal | Message FCM envoyé par le serveur |
|---|---|---|---|
| Messages, demandes de contact, notifications (`message.received`, `CONTACT_MESSAGE_NEW`…) | `agrikonnect-messages` | importance HAUTE, son par défaut, vibration `[0,250,250,250]`, contenu masqué sur l'écran verrouillé | notification + données ; `android.priority=HIGH` ; `android.notification.channel_id=agrikonnect-messages`, `sound=default`, `notification_priority=PRIORITY_HIGH` |
| Appels entrants (`call.incoming`) | `agrikonnect-calls` | importance MAX, son par défaut, vibration `[0,500,300,500,300,500]`, visible sur l'écran verrouillé, traverse « Ne pas déranger » | **données seules** ; `android.priority=HIGH` ; TTL ≤ 30 s ; `data` : `channelId`, `categoryId=incoming-call`, `callId`, `callerName`, `callType=audio`, `sound=default` |

**Pourquoi l'appel reste un message de données.** Un bloc `notification` ferait afficher par Android une notification ordinaire, en plus de l'écran d'appel natif (ConnectionService), ce qui donnerait deux sonneries. Le message de données haute priorité réveille l'application, même en Doze, et c'est elle qui affiche l'écran d'appel du système.

**Comportement selon l'état de l'application :**
- **Ouverte :** l'écran Accepter / Refuser s'affiche, avec une sonnerie en boucle (`assets/sons/sonnerie-appel.wav`, lue par expo-audio) et une vibration répétée. Les deux s'arrêtent dès que l'utilisateur répond ou refuse, que l'appel se termine, ou à l'expiration de la sonnerie (`ringExpiresAt` + 2 s, puis confirmation par le serveur `calls.expireRinging`).
- **iOS :** l'appel passe par une notification VoIP (PushKit, CallKit). Sans jeton VoIP, le serveur envoie une alerte de repli avec `sound=default` et `category=incoming-call`.

**Permissions Android du build push :** `POST_NOTIFICATIONS`, `WAKE_LOCK`, `VIBRATE` et `USE_FULL_SCREEN_INTENT`. Les builds avec appels natifs ajoutent `MANAGE_OWN_CALLS`, `FOREGROUND_SERVICE_PHONE_CALL`, etc.

> Google Play n'autorise `USE_FULL_SCREEN_INTENT` que pour les applications d'appel ou d'alarme. AgriKonnect entre dans ce cas grâce à ses appels audio : il faut le déclarer dans la console Play, rubrique « Contenu de l'application », section « Intention plein écran ».

## 2. Fournir `google-services.json` à EAS

Le fichier n'est **jamais** commité : il figure dans `.gitignore`. `app.config.ts` lit son chemin dans la variable `GOOGLE_SERVICES_JSON`. À défaut, il utilise `./google-services.json` s'il est présent en local. Sur EAS, la variable doit être de **type fichier**.

1. Télécharger le fichier depuis la console Firebase : Paramètres du projet → Vos applications → Android `africa.agrikonnect`. Le placer dans `apps/Mobile/`.
2. Se connecter et se placer dans le projet :
   ```bash
   cd apps/Mobile
   npx eas-cli login
   ```
3. Créer la variable de type fichier pour les trois environnements utilisés par `eas.json` :
   ```bash
   npx eas-cli env:create \
     --scope project \
     --name GOOGLE_SERVICES_JSON \
     --type file \
     --value ./google-services.json \
     --environment development \
     --environment preview \
     --environment production \
     --visibility secret
   ```
   Pour l'iOS, procéder de même avec `--name GOOGLE_SERVICE_INFO_PLIST --value ./GoogleService-Info.plist`.
4. Vérifier :
   ```bash
   npx eas-cli env:list --environment preview
   ```
   `GOOGLE_SERVICES_JSON` doit apparaître avec le type `file`. Au moment du build, EAS dépose le fichier sur la machine de build et place son chemin dans la variable, qui est alors lue par `app.config.ts`.
5. Pour remplacer le fichier plus tard :
   ```bash
   npx eas-cli env:update --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview
   ```
6. Lancer un build :
   ```bash
   npx eas-cli build --profile preview --platform android
   ```

> **Attention : le profil `production` d'`eas.json` ne définit ni `EXPO_PUBLIC_PUSH` ni `EXPO_PUBLIC_NATIVE_CALLS`.** Un build `production` est donc produit **sans push ni appels**. Ajouter ces deux drapeaux au profil (ou en variables d'environnement EAS `production`) avant la mise en production.

**Côté serveur**, renseigner `PUSH_ENABLED=true` et les identifiants FCM (`FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` ou `FIREBASE_SERVICE_ACCOUNT_PATH`), puis vérifier `CALL_RING_TIMEOUT_SECONDS` (45 par défaut). Le TTL du push d'appel est plafonné à 30 s.

## 3. Contrôles automatiques avant le build

```bash
npm run test:v1                      # racine : unitaires (dont backend/tests/push.test.mjs) + bout en bout
cd apps/Mobile
npx tsc --noEmit
node --test --experimental-strip-types tests/*.test.mts   # dont tests/sonneries-canaux.test.mts
npx expo-doctor                      # attendu : 20/20
```

## 4. Recette manuelle sur téléphone

Il faut deux comptes (A appelle, B reçoit), avec B sur un téléphone Android réel équipé d'un build `preview` ou `development` (pas Expo Go).

| N° | Scénario | Résultat attendu |
|---|---|---|
| 1 | B ouvre l'application et accepte les notifications | Paramètres Android → Applications → AgriKonnect → Notifications : deux catégories, « Messages et notifications » et « Appels entrants » |
| 2 | A envoie un message à B, application de B fermée | Notification avec le son par défaut et une vibration courte ; un toucher ouvre la conversation |
| 3 | Un visiteur envoie le formulaire `/contact`, B est ADMIN | Notification « Nouveau message de contact » avec son ; un toucher ouvre `/admin/contact-messages` |
| 4 | A appelle B, téléphone de B **verrouillé**, écran éteint | Écran d'appel plein écran, sonnerie et vibration longue |
| 5 | Même essai, téléphone en mode Doze (`adb shell dumpsys deviceidle force-idle`) | Le téléphone sonne quand même (FCM priorité haute) |
| 6 | A appelle B, application de B **ouverte** | Écran Accepter / Refuser, sonnerie en boucle et vibration |
| 7 | Pendant le scénario 6, B touche « Accepter » ou « Refuser » | Son et vibration s'arrêtent immédiatement |
| 8 | Pendant le scénario 6, B ne répond pas | Arrêt à l'échéance de la sonnerie ; l'appel passe en « manqué » |
| 9 | A raccroche pendant que B sonne | Arrêt de la sonnerie (`APPEL_TERMINE`) sur l'écran in-app comme sur l'écran système |
| 10 | B active « Ne pas déranger » | L'appel sonne (canal `agrikonnect-calls`) ; les messages restent silencieux |

**Si un essai échoue :**
- Paramètres → Notifications de l'application : l'écran `EtatPush` doit afficher « enregistré ».
- `adb logcat | grep -i -E "fcm|agrikonnect|ReactNativeJS"`.

**Si les canaux ont été créés par une ancienne version :** Android conserve leurs réglages. Désinstaller puis réinstaller l'application pour les recréer.
