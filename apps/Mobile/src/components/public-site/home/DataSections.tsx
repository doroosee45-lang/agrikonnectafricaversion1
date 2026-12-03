import { VERT } from '../../../theme/agrikonnect';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import { formatDate, formatNumber, formatRelative } from '@/lib/format';
import { COLORS, DARK, TINTS } from '@/theme/colors';
import { DURATION } from '@/theme/motion';
import { RADIUS, SPACING } from '@/theme/space';
import { RequestError } from '@/services/api/types';
import { useSoilStats } from '@/hooks/usePublicData';

import {
  AdvisoryNotice,
  Button,
  Card,
  Chip,
  Divider,
  ErrorState,
  Input,
  LoadingState,
  ProvenanceTag,
  Reveal,
  Section,
  Text,
} from '@/components/ui';

/**
 * Section 9 — statistiques de sol agrégées.
 *
 * Affichage brut de `GET /public/soil-stats`, y compris les groupes supprimés
 * par le k-anonymat : la règle de protection fait partie de l'information.
 */
export function SoilSection() {
  const { t, locale } = useI18n();
  const { data, isLoading, isError, error, refetch } = useSoilStats();

  return (
    <Section compact
      index={7}
      eyebrow={t('ui.donneesDeSol')}
      title={t('ui.ceQueLeReseauSaitDes')}
      subtitle={t('ui.moyennesDeParametresMesuresGroupeesPar_6b87a')}
      background={COLORS.pureWhite}
    >
      {isLoading ? (
        <LoadingState count={2} height={120} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data || data.rows.length === 0 ? (
        <Card tone="paper">
          <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.aucuneStatistiquePubliableChaqueGroupeDe', { value: data?.kAnonymity ?? 10 })}</Text>
        </Card>
      ) : (
        <View style={styles.soilLayout}>
          {data.rows.map((row, index) => (
            <Reveal key={row.countryCode} index={index} variant="up">
              <Card tone="white" style={styles.soilCard}>
                <View style={styles.soilHeader}>
                  <Text preset="h2" color={COLORS.textPrimary}>
                    {row.countryCode}
                  </Text>
                  <Chip label={`${formatNumber(row.assessments, locale)} analyses`} tone="forest" size="sm" />
                </View>

                {row.parameters.length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.aucunParametreAtteintLeSeuilDe')}</Text>
                ) : (
                  <View style={styles.paramList}>
                    {row.parameters.map((parameter) => (
                      <View key={parameter.parameter} style={styles.paramRow}>
                        <Text preset="bodyMedium" color={COLORS.textPrimary}>
                          {parameter.parameter}
                        </Text>
                        <View style={styles.paramValueRow}>
                          <Text preset="numeric" color={COLORS.forestGreen} style={styles.paramValue}>
                            {formatNumber(parameter.mean, locale, 2)}
                          </Text>
                          <ProvenanceTag kind="measured" label={t('ui.echantillons_4b9f2', { samples: parameter.samples })} />
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {row.withheldParameters.length > 0 ? (
                  <Text preset="caption" color={COLORS.slateGray} style={styles.lineHeight}>{t('ui.nonPubliesTropPeuDeMesures', { value: row.withheldParameters.join(', ') })}</Text>
                ) : null}
              </Card>
            </Reveal>
          ))}

          <Reveal variant="fade">
            <Card tone="pale" style={styles.soilRule}>
              <Ionicons name="lock-closed-outline" size={16} color={COLORS.forestGreen} />
              <View style={styles.soilRuleBody}>
                <Text preset="bodyMedium" color={COLORS.textPrimary}>
                  {data.provenance.rule}
                </Text>
                <Text preset="caption" color={COLORS.slateGray} style={styles.lineHeight}>
                  {data.provenance.method} — {data.provenance.individuals}.
                </Text>
                {data.suppressedGroups.length > 0 ? (
                  <Text preset="caption" color={COLORS.slateGray} style={styles.lineHeight}>{t('ui.groupesSupprimes_61933', { value: data.suppressedGroups.map((g) => `${g.countryCode} (${g.assessments})`).join(', ') })}</Text>
                ) : null}
              </View>
            </Card>
          </Reveal>
        </View>
      )}
    </Section>
  );
}

/**
 * Section 10 — le moteur de diagnostic.
 *
 * Les fiabilités affichées sont les constantes réelles du moteur géospatial ;
 * l'avertissement final est obligatoire : la sortie est une aide à la décision.
 */
export function AiSection() {
  const { t } = useI18n();

  const ladder = [
    { label: t('ui.laboratoire'), value: 0.95, color: COLORS.success },
    { label: t('ui.capteurTerrain'), value: 0.85, color: COLORS.success },
    { label: t('ui.drone'), value: 0.8, color: COLORS.info },
    { label: t('ui.satellite_d1ffe'), value: 0.7, color: COLORS.info },
    { label: t('ui.photoTerrain'), value: 0.55, color: COLORS.warning },
    { label: t('common.declared'), value: 0.4, color: COLORS.slateGray },
  ];

  return (
    <View style={styles.aiWrapper}>
      <View style={styles.aiInner}>
        <View style={styles.aiGrid}>
          <Reveal variant="left" style={styles.aiText}>
            <Text preset="overline" color={COLORS.gold}>{t('ui.aideALaDecision')}</Text>
            <Text preset="display" color={DARK.text} style={styles.aiTitle}>
              {t('home.aiTitle')}
            </Text>
            <Text preset="lead" color="rgba(246, 247, 242, 0.74)" style={styles.lineHeight}>
              {t('home.aiSubtitle')}
            </Text>

            <View style={styles.aiBullets}>
              {[
                t('ui.poidsDUneSourceFiabiliteQualite'),
                t('ui.lesSourcesEnDesaccordSontAffichees'),
                t('ui.leMoteurNeDeclencheAucuneRecommandation'),
              ].map((item) => (
                <View key={item} style={styles.aiBullet}>
                  <Ionicons name="checkmark" size={13} color={COLORS.livingGreen} />
                  <Text preset="bodySm" color="rgba(246, 247, 242, 0.8)" style={styles.lineHeight}>
                    {item}
                  </Text>
                </View>
              ))}
            </View>

            <Button
              label={t('ui.ouvrirMonDiagnostic')}
              onPress={() => router.push('/farmer/soil')}
              variant="gold"
              icon="flask-outline"
            />
          </Reveal>

          <Reveal index={1} variant="right" style={styles.aiLadder}>
            <Card tone="ink" style={styles.ladderCard}>
              <Text preset="overline" color={COLORS.gold}>{t('ui.echelleDeFiabilite')}</Text>
              {ladder.map((step) => (
                <View key={step.label} style={styles.ladderRow}>
                  <Text preset="caption" color={DARK.textMuted} style={styles.ladderLabel}>
                    {step.label}
                  </Text>
                  <View style={styles.ladderTrack}>
                    <View
                      style={[
                        styles.ladderFill,
                        { width: `${step.value * 100}%`, backgroundColor: step.color },
                      ]}
                    />
                  </View>
                  <Text preset="caption" color={DARK.text}>
                    {step.value.toFixed(2)}
                  </Text>
                </View>
              ))}
              <Text preset="caption" color={DARK.textFaint} style={styles.lineHeight}>{t('ui.constantesDuMoteurGeospatialFiabiliteDe')}</Text>
            </Card>
          </Reveal>
        </View>

        <Reveal variant="fade">
          <AdvisoryNotice text={t('home.aiWarning')} />
        </Reveal>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lineHeight: { lineHeight: 20 },
  traceLayout: { gap: SPACING.lg },
  traceLayoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  traceForm: { flex: 1 },
  traceResult: { flex: 1.2 },
  traceCard: { gap: SPACING.md },
  traceHint: { gap: SPACING.sm, alignItems: 'flex-start' },
  lotCard: { gap: SPACING.md },
  lotHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: SPACING.sm },
  lotMeta: { gap: 2 },
  publishedList: { gap: SPACING.sm },
  publishedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: DARK.border,
  },
  timeline: { gap: SPACING.md },
  timelineRow: { flexDirection: 'row', gap: SPACING.md },
  timelineDotColumn: { alignItems: 'center', width: 12 },
  timelineDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  timelineLine: { flex: 1, width: 1, backgroundColor: DARK.border, marginTop: 4 },
  timelineBody: { flex: 1, gap: 2 },
  lotWarning: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  soilLayout: { gap: SPACING.md },
  soilCard: { gap: SPACING.md },
  soilHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  paramList: { gap: SPACING.sm },
  paramRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: VERT[100],
  },
  paramValueRow: { alignItems: 'flex-end', gap: 2 },
  paramValue: { fontSize: 20, lineHeight: 24 },
  soilRule: { flexDirection: 'row', gap: SPACING.md, alignItems: 'flex-start' },
  soilRuleBody: { flex: 1, gap: SPACING.xs },
  aiWrapper: { backgroundColor: DARK.bg, width: '100%' },
  aiInner: {
    paddingHorizontal: 20,
    paddingVertical: 56,
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
    gap: SPACING.xl,
  },
  aiGrid: { gap: SPACING.xl },
  aiText: { gap: SPACING.md, flex: 1 },
  aiTitle: { maxWidth: 520 },
  aiBullets: { gap: SPACING.sm, marginVertical: SPACING.sm },
  aiBullet: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  aiLadder: { flex: 1 },
  ladderCard: { gap: SPACING.md },
  ladderRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  ladderLabel: { width: 104 },
  ladderTrack: { flex: 1, height: 6, borderRadius: RADIUS.pill, backgroundColor: 'rgba(246,247,242,0.12)' },
  ladderFill: { height: 6, borderRadius: RADIUS.pill },
});

export const SOIL_TINT = TINTS.successBg;
