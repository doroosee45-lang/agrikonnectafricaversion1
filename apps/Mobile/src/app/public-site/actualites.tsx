import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import { Card, Chip, PressableCard, Reveal, Section, Text } from '@/components/ui';
import { RELEASE_TRACK } from '@/lib/platform';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

/**
 * Journal du réseau (surface publique).
 *
 * Aucun contenu éditorial n'est inventé : le journal décrit le périmètre
 * fonctionnel réellement livré, lu dans `RELEASE_TRACK`.
 */
export default function PublicSiteActualites() {
  const { t } = useI18n();
  return (
    <PublicShell active="actualites">
      <PageHeader index="08" eyebrow={t('ui.journal')} title={t('ui.ceQueLaPlateformeSaitFaire_003d4')} subtitle={t('ui.perimetreLivreVersionParVersionSans')} />
      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <View style={styles.list}>
          {RELEASE_TRACK.map((release, index) => (
            <Reveal key={release.tag} index={index} variant="up">
              <PressableCard onPress={() => router.push(`/public-site/actualites/${release.tag.toLowerCase()}` as never)}>
                <View style={styles.card}>
                  <View style={styles.chips}>
                    <Chip label={release.tag} tone="success" size="sm" />
                    <Chip label={release.name} tone="neutral" size="sm" />
                  </View>
                  <Text preset="bodySm" color={COLORS.slateGray}>{release.body}</Text>
                </View>
              </PressableCard>
            </Reveal>
          ))}
        </View>
      </Section>
    </PublicShell>
  );
}
const styles = StyleSheet.create({ section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl }, list: { gap: SPACING.sm }, card: { gap: SPACING.xs }, chips: { flexDirection: 'row', gap: SPACING.xs } });
