import { Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useEffect, useState } from 'react';

import { IconButton, PressableScale, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { COLORS, TINTS } from '@/theme/colors';
import { DURATION, EASE } from '@/theme/motion';
import { LAYOUT, RADIUS, SPACING } from '@/theme/space';
import { useAuthStore } from '@/store/auth';
import { BandeauSynchro } from '@/components/app/BandeauSynchro';
import { MenuEspace } from '@/components/app/MenuEspace';
import { COULEUR_ACTIVE } from '@/components/navigation/barreBasse';

/**
 * En-tête de l'espace producteur : identité, complétude du dossier et accès
 * rapides au profil et aux notifications.
 *
 * Navigation : comme sur le Web, le bouton ☰ est TOUJOURS en haut à gauche et
 * ouvre le tiroir de l'espace depuis la gauche (MenuEspace = barre latérale
 * Web « Mon exploitation », mêmes entrées et mêmes droits d'affichage).
 */
export function FarmerHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { t } = useI18n();
  const user = useAuthStore((state) => state.user);
  const completeness = useAuthStore((state) => state.completeness);
  const [menuVisible, setMenuVisible] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming((completeness?.percent ?? 0) / 100, {
      duration: DURATION.reveal,
      easing: EASE.emphasize,
    });
  }, [completeness?.percent, progress]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.row}>
          <IconButton
            icon="menu-outline"
            onPress={() => setMenuVisible(true)}
            accessibilityLabel={t('ui.menuPrincipal')}
            color={COULEUR_ACTIVE}
            diameter={40}
            bordered={false}
          />
          <PressableScale onPress={() => router.push('/farmer/profile')} style={styles.identity}>
            <View style={styles.avatar}>
              <Text preset="caption" color={COLORS.forestGreen}>
                {`${user?.firstName?.slice(0, 1) ?? ''}${user?.lastName?.slice(0, 1) ?? ''}`.toUpperCase()}
              </Text>
            </View>
            <View>
              <Text preset="caption" color={COLORS.slateGray}>
                {t('farmer.title')}
              </Text>
              <Text preset="bodyMedium" color={COLORS.textPrimary}>
                {user ? `${user.firstName} ${user.lastName}` : '—'}
              </Text>
            </View>
          </PressableScale>

          <View style={styles.actions}>
            <IconButton icon="globe-outline" onPress={() => router.push('/accueil')} accessibilityLabel={t('ui.visiterLeSitePublic')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
            <IconButton icon="notifications-outline" onPress={() => router.push('/notifications')} accessibilityLabel={t('nav.notifications')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
            <IconButton icon="settings-outline" onPress={() => router.push('/farmer/settings')} accessibilityLabel={t('ui.parametres_ef8f0')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
          </View>
        </View>

        <View style={styles.titleBlock}>
          <Text preset="h1" color={COULEUR_ACTIVE}>
            {title}
          </Text>
          {subtitle ? (
            <Text preset="bodySm" color={COLORS.slateGray} style={styles.subtitle}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {completeness ? (
          <PressableScale onPress={() => router.push('/farmer/profile')} style={styles.completeness}>
            <View style={styles.completenessRow}>
              <Ionicons name="checkmark-done-outline" size={14} color={COLORS.livingGreen} />
              <Text preset="caption" color={COLORS.slateGray}>{t('ui.dossierCompleteA', { percent: completeness.percent })}</Text>
              {completeness.missing.length > 0 ? (
                <Text preset="caption" color={COLORS.forestGreen}>{t('ui.restantS', { length: completeness.missing.length })}</Text>
              ) : null}
            </View>
            <View style={styles.track}>
              <Animated.View style={[styles.fill, bar]} />
            </View>
          </PressableScale>
        ) : null}
      </View>
      <MenuEspace espace="farmer" visible={menuVisible} onFermer={() => setMenuVisible(false)} />
      <View style={styles.bandeauSynchro}>
        <BandeauSynchro />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bandeauSynchro: { paddingHorizontal: LAYOUT.screenPadding },
  // Même habillage que les autres barres : fond blanc, filet fin, ombre légère.
  safe: { backgroundColor: COLORS.pureWhite, borderBottomWidth: 1, borderBottomColor: COLORS.lightBorder, ...Platform.select({ android: { elevation: 8 }, default: { boxShadow: '0 2px 12px rgba(12,30,21,0.08)' } }), },
  header: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingBottom: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  // ☰ à gauche, identité au centre (prend la place libre), actions à droite.
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: TINTS.livingGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: SPACING.sm },
  titleBlock: { gap: 2 },
  subtitle: { lineHeight: 19 },
  completeness: { gap: SPACING.xs },
  completenessRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  track: { height: 6, borderRadius: RADIUS.pill, backgroundColor: TINTS.forestGreenBg, overflow: 'hidden' },
  fill: { height: 6, borderRadius: RADIUS.pill, backgroundColor: COLORS.livingGreen },
});
