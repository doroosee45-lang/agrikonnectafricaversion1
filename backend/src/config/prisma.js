import { PrismaClient } from '@prisma/client';
import { env } from './env.js';
import { urlExecutionPrisma } from './databaseUrl.js';

// Pooler Supabase : URL d'exécution corrigée (mode transaction, pgbouncer, connection_limit).
const { url: urlExecution, corrections } = urlExecutionPrisma(env.DATABASE_URL);
if (corrections.length > 0) {
  console.warn(`⚠️  DATABASE_URL corrigée pour l'exécution : ${corrections.join(', ')}. Corrige aussi la variable (backend/docs/SUPABASE_CONNEXIONS.md).`);
}

/**
 * En dev, le rechargement à chaud de Node peut recréer des clients
 * et saturer les connexions Postgres : on réutilise l'instance globale.
 */
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.isProd ? ['error'] : ['warn', 'error'],
    ...(urlExecution ? { datasources: { db: { url: urlExecution } } } : {}),
  });

if (!env.isProd) globalForPrisma.prisma = prisma;
