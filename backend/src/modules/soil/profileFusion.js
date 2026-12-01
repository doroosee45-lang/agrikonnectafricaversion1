/**
 * Exigences CDC couvertes : SOIL-02.
 *
 * Profil de sol d'une parcelle (V1, piste S1) : fusion des mesures connues,
 * paramètre par paramètre. Extrait du moteur d'intelligence agronomique S2/S3,
 * qui n'est pas monté dans la V1 (compatibilité, rotation, plan, rendement).
 *
 * Aucune donnée n'est inventée : une valeur absente reste absente, et chaque
 * valeur retenue garde sa source, sa date et ses alternatives.
 */
import { prisma } from '../../config/prisma.js';

/** §6.5 — priorité de fusion des sources (1 = la plus fiable). */
export const SOURCE_PRIORITY = {
  measured_lab: 1,
  measured_sensor: 2,
  satellite: 3,
  photo_interpreted: 4,
  third_party_verified: 5,
  derived: 6,
  estimated: 7,
  declared: 8,
};

/**
 * Fusionne toutes les mesures connues d'une parcelle, paramètre par paramètre.
 * La valeur retenue est celle de la source la plus fiable ; les autres sont
 * conservées comme alternatives (traçabilité intégrale).
 */
export const fuseProfile = async (plotId) => {
  const assessments = await prisma.soilAssessment.findMany({
    where: { plotId, deletedAt: null },
    orderBy: { assessedAt: 'desc' },
    include: { parameters: true },
  });

  const byKey = new Map();
  for (const assessment of assessments) {
    for (const parameter of assessment.parameters) {
      const candidate = {
        value: parameter.value,
        numericValue: parameter.numericValue,
        unit: parameter.unit,
        source: parameter.source,
        method: parameter.method,
        confidence: parameter.confidence,
        measuredAt: parameter.measuredAt,
        assessedAt: assessment.assessedAt,
        assessmentId: assessment.id,
        priority: SOURCE_PRIORITY[parameter.source] ?? 99,
      };
      if (!byKey.has(parameter.key)) byKey.set(parameter.key, []);
      byKey.get(parameter.key).push(candidate);
    }
  }

  const parameters = {};
  for (const [key, candidates] of byKey.entries()) {
    // Priorité de source, puis fraîcheur.
    // NB : la confiance déclarée n'intervient PAS dans ce classement — deux
    // mesures de même source et de même date restent dans l'ordre d'insertion.
    // Elle est conservée sur le paramètre retenu et remonte dans l'explication.
    const sorted = [...candidates].sort(
      (a, b) =>
        a.priority - b.priority ||
        new Date(b.measuredAt ?? b.assessedAt) - new Date(a.measuredAt ?? a.assessedAt),
    );
    const [best, ...others] = sorted;
    parameters[key] = {
      value: best.value,
      numericValue: best.numericValue,
      unit: best.unit,
      source: best.source,
      confidence: best.confidence,
      measuredAt: best.measuredAt ?? best.assessedAt,
      assessmentId: best.assessmentId,
      alternatives: others.map((o) => ({
        value: o.value,
        numericValue: o.numericValue,
        source: o.source,
        measuredAt: o.measuredAt ?? o.assessedAt,
      })),
    };
  }

  return {
    plotId,
    parameters,
    sourcesUsed: [...new Set(Object.values(parameters).flatMap((p) => p.source))],
    assessmentCount: assessments.length,
    priorityOrder: Object.entries(SOURCE_PRIORITY)
      .sort((a, b) => a[1] - b[1])
      .map(([source, rank]) => ({ source, rank })),
  };
};
