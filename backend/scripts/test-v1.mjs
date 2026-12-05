#!/usr/bin/env node
/**
 * Suite de tests du **seul périmètre V1** — `npm run test:v1`.
 *
 * Deux phases, chacune isolée de la base réelle configurée dans `.env` :
 *
 * 1. **Tests unitaires et d'intégration sans base** : lancés avec une
 *    `DATABASE_URL` / `DIRECT_URL` pointant vers un port local fermé. Un test
 *    qui contournerait le double Prisma (`tests/helpers/fakePrisma.mjs`) échoue
 *    donc sur une connexion refusée — il ne peut JAMAIS écrire dans Supabase.
 *    (`dotenv` ne remplace pas une variable déjà posée.)
 * 2. **Parcours de bout en bout V1** (`tests/e2eV1Flow.test.mjs`) : le harnais
 *    démarre son propre PostgreSQL embarqué et impose son URL avant de charger
 *    l'application.
 *
 * Les fichiers de tests des modules gelés (V2 à V5 : market, alerts, iot,
 * projects, publicapi, commandes, clés d’API publique…) n'en font pas partie : ils importent des modules qui
 * ne sont pas montés dans la V1. Ils restent dans `npm test` pour le jour où
 * leur module sera réintégré.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const TESTS_UNITAIRES_V1 = [
  // Identité, profil, authentification, MFA
  'tests/profileSettings.test.mjs',
  'tests/authShortcut.test.mjs',
  'tests/authRateLimitV1.test.mjs',
  'tests/settingsKeyV1.test.mjs',
  'tests/sentryV1.test.mjs',
  'tests/mfaBackupCodes.test.mjs',
  'tests/mfaSecretExposure.test.mjs',
  'tests/phoneE164Alignment.test.mjs',
  'tests/formsV1.test.mjs',
  // Administration V1
  'tests/adminDashboard.test.mjs',
  'tests/adminGovernance.test.mjs',
  'tests/adminSettings.test.mjs',
  'tests/adminMonitoring.test.mjs',
  'tests/adminNotifications.test.mjs',
  'tests/adminOperations.test.mjs',
  // Audit K-7 (Lot C) : une seule permission pour les deux routes de décision.
  'tests/k7DecisionVerification.test.mjs',
  'tests/adminSecurity.test.mjs',
  'tests/adminUsers.test.mjs',
  // Exigences V1, socle et lots d'audit
  'tests/req-v1.integration.test.mjs',
  'tests/families-v1.integration.test.mjs',
  'tests/stabilisationV1.test.mjs',
  'tests/socleV1Consolidation.test.mjs',
  'tests/auditLot1.test.mjs',
  'tests/auditLot2.test.mjs',
  'tests/auditLot3.test.mjs',
  'tests/logic.test.mjs',
  // Contrat d'API, erreurs, i18n, liens
  'tests/errorCodeContract.test.mjs',
  'tests/openapiNotes.test.mjs',
  'tests/i18n.test.mjs',
  'tests/webLinks.test.mjs',
  'tests/publicWebUrl.test.mjs',
  'tests/startupReport.test.mjs',
  'tests/databaseUrl.test.mjs',
  'tests/rateLimitDeposit.test.mjs',
  'tests/jobs.integration.test.mjs',
  // Médias et fichiers
  'tests/fileMagic.test.mjs',
  'tests/fileParsers.test.mjs',
  'tests/multipartS3.test.mjs',
  'tests/storageKeysV1.test.mjs',
  // Messagerie, appels, notifications (SMS, e-mail, push)
  'tests/messaging.integration.test.mjs',
  'tests/messagingConfig.test.mjs',
  'tests/calls.test.mjs',
  'tests/push.test.mjs',
  // Audit F-04 (Lot C) : notifications multiples par lots, requêtes en nombre constant.
  'tests/notifyManyF04.test.mjs',
  // Audit F-09 (Lot C) : gabarits i18n — équivalence stricte et coût borné.
  'tests/i18nGabaritsF09.test.mjs',
  // Audit F-10 (Lot C) : pas de détournement d'un jeton push actif.
  'tests/pushTokenF10.test.mjs',
  'tests/quietHours.test.mjs',
  'tests/twilioErrors.test.mjs',
  'tests/twilioFallback.test.mjs',
  'tests/twilioSms.test.mjs',
  // Remédiation pré-production (audit docs/AUDIT_PREPROD_BACKEND_DB_V1.md)
  'tests/remediationPreprodV1.test.mjs',
  'tests/rateLimitFailSafe.test.mjs',
  // P-02 : motifs, cycle MESSAGE, PV/PR, préférences DN-2, TSEC-06 et TSEC-09.
  'tests/p02Unitaires.test.mjs',
  // Messagerie : base de production en retard de migration P-02, anciennes données NULL.
  'tests/messagingProdTolerance.test.mjs',
];

export const TESTS_E2E_V1 = [
  'tests/e2eV1Flow.test.mjs',
  'tests/e2eCorrectionsAuditV1.test.mjs',
  // Contact direct AgriKonnect Africa (page publique /contact, sans compte).
  'tests/e2e/contactDirectV1.e2e.test.mjs',
  // Remédiation pré-production : H-01, H-02, M-03 à M-08, M-11, F-05.
  'tests/e2e/remediationPreprodV1.e2e.test.mjs',
  // Surface anonyme V1 : statut de chaque route sans jeton, figé par
  // tests/e2e/fixtures/surface-anonyme.json (aucun 2xx hors liste publique).
  'tests/e2e/surfacePublique.e2e.test.mjs',
  // Audit F-10 (Lot C) : jeton push — deux chemins d'enregistrement, transaction réelle.
  'tests/e2e/pushTokenF10.e2e.test.mjs',
  // Audit F-10 / constat C1 : push et sonneries de bout en bout (transport FCM/APNs simulé).
  'tests/e2e/push.e2e.test.mjs',
  // Audit F-04 (Lot C) : déduplication réelle, équivalence avec `notify`, volume.
  'tests/e2e/notifyManyF04.e2e.test.mjs',
  // P-02 : blocage individuel, visibilité, signaux, appels, signalements, modération.
  'tests/e2e/p02BlocageModeration.e2e.test.mjs',
  // P-02 / P02-BF-01 : reprise locale des anciens signalements (simulation, anomalies, idempotence).
  'tests/e2e/p02RepriseSignalements.e2e.test.mjs',
];

/** Base volontairement injoignable : port 1, jamais ouvert. */
const BASE_ISOLEE = 'postgresql://isolation:isolation@127.0.0.1:1/test_v1_isole';

const lancer = (titre, fichiers, envSupplementaire, options = []) => {
  console.log(`\n━━ ${titre} (${fichiers.length} fichier(s)) ━━`);
  const r = spawnSync(
    process.execPath,
    ['--test', '--test-force-exit', ...options, ...fichiers],
    { cwd: racine, stdio: 'inherit', env: { ...process.env, ...envSupplementaire } },
  );
  return r.status ?? 1;
};

const estModulePrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (estModulePrincipal) {
  const unitaires = lancer(
    'V1 — tests unitaires et d’intégration (base réelle inaccessible)',
    TESTS_UNITAIRES_V1,
    // SENTRY_DSN vide : aucune supervision, aucun appel réseau pendant les tests.
    { DATABASE_URL: BASE_ISOLEE, DIRECT_URL: BASE_ISOLEE, JOBS_ENABLED: 'true', SENTRY_DSN: '' },
    ['--test-concurrency=2', '--test-timeout=240000'],
  );
  const e2e = lancer(
    'V1 — parcours de bout en bout (PostgreSQL embarqué)',
    TESTS_E2E_V1,
    { SENTRY_DSN: '' },
    ['--test-concurrency=1', '--test-timeout=400000'],
  );

  console.log(`\nRésultat test:v1 — unitaires : ${unitaires === 0 ? 'OK' : 'ÉCHEC'} · bout en bout : ${e2e === 0 ? 'OK' : 'ÉCHEC'}`);
  process.exit(unitaires === 0 && e2e === 0 ? 0 : 1);
}
