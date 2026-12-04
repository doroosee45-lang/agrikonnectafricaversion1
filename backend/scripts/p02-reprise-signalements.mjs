#!/usr/bin/env node
/**
 * P02-BF-01 — reprise LOCALE des anciens signalements de messages.
 *
 *   node scripts/p02-reprise-signalements.mjs                 # simulation (par défaut)
 *   node scripts/p02-reprise-signalements.mjs --appliquer     # écriture
 *   node scripts/p02-reprise-signalements.mjs --rapport chemin.json
 *
 * GARDE (QC-15, autorisation du 04/12/2026) : le script REFUSE toute base qui
 * n'est pas locale (127.0.0.1, localhost, ::1). Aucune exécution sur Supabase
 * ni sur une base distante n'est autorisée ; elle exigerait une autorisation
 * distincte. L'URL n'est jamais affichée (elle peut contenir un secret).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const appliquer = args.includes('--appliquer');
const iRapport = args.indexOf('--rapport');
const cheminRapport = iRapport >= 0 ? args[iRapport + 1] : null;

const HOTES_LOCAUX = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export const baseEstLocale = (url) => {
  try {
    return HOTES_LOCAUX.has(new URL(String(url)).hostname);
  } catch {
    return false;
  }
};

const estModulePrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (estModulePrincipal) {
  const url = process.env.DATABASE_URL;
  if (!baseEstLocale(url)) {
    console.error('Refus : DATABASE_URL ne désigne pas une base LOCALE. Reprise distante non autorisée (QC-15).');
    process.exit(2);
  }
  const { prisma } = await import('../src/config/prisma.js');
  const { reprendreSignalements } = await import('../src/modules/reports/reportBackfill.js');
  try {
    const rapport = await reprendreSignalements({ db: prisma, appliquer });
    const texte = JSON.stringify(rapport, null, 2);
    if (cheminRapport) fs.writeFileSync(cheminRapport, `${texte}\n`);
    console.log(`Reprise P02-BF-01 — mode ${rapport.mode}`);
    console.log(`  entrées examinées : ${rapport.examinees}`);
    console.log(`  signalements ${appliquer ? 'créés' : 'à créer'} : ${rapport.creees}`);
    console.log(`  déjà présents : ${rapport.dejaPresentes}`);
    console.log(`  anomalies : ${rapport.anomalies.length}`);
    for (const a of rapport.anomalies) console.log(`    - ${a.type} (audit ${a.auditLogId})`);
  } finally {
    await prisma.$disconnect();
  }
}
