import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { BandeauSynchro } from '@/components/app/BandeauSynchro';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';

import { IconButton, Text } from '@/components/ui';
import { RAYON, TACTILE } from '@/theme/agrikonnect';
import { COLORS } from '@/theme/colors';
import { LAYOUT, SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';
import { getEspaceRoute, getUserProfileRoute, getUserSettingsRoute, resolveActiveContext } from '@/lib/redirects';
import { espaceCourant, espaceDeRoute } from '@/lib/space-nav';
import { MenuEspace } from '@/components/app/MenuEspace';
import { COULEUR_ACTIVE } from '@/components/navigation/barreBasse';
import { useAuthStore } from '@/store/auth';

/**
 * En-tête Horizon des écrans applicatifs authentifiés (Mobile) :
 * retour optionnel, titre + sous-titre, CTA contextuel vert Horizon,
 * et raccourcis site public / notifications / profil.
 *
 * Navigation : comme sur le Web, bouton ☰ TOUJOURS en haut à gauche, qui
 * ouvre le tiroir de l'espace courant depuis la gauche (MenuEspace).
 */
export function AppHeader({
  title,
  subtitle,
  back = true,
  showNotifications = true,
  ctaLabel,
  onCtaPress,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  showNotifications?: boolean;
  ctaLabel?: string;
  onCtaPress?: () => void;
}) {
  const { t } = useI18n();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const context = resolveActiveContext(user);
  const roles = context.roles;
  const profileRoute = getUserProfileRoute(roles);
  const settingsRoute = getUserSettingsRoute(roles, permissions);
  const authentifie = useAuthStore((state) => state.status === 'authenticated');
  const chemin = usePathname();
  const [menuOuvert, setMenuOuvert] = useState(false);
  // Espace affiché : celui de l'écran courant, sinon celui du rôle (jamais déduit des permissions d'écriture).
  const espace = espaceCourant(chemin, espaceDeRoute(getEspaceRoute(roles, permissions)));
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.row}>
          {authentifie ? (
            <IconButton icon="menu-outline" onPress={() => setMenuOuvert(true)} accessibilityLabel={t('ui.menuPrincipal')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
          ) : null}
          {back ? <IconButton icon="chevron-back" onPress={() => router.back()} accessibilityLabel={t('common.back')} color={COULEUR_ACTIVE} diameter={40} bordered={false} /> : null}
          <View style={styles.flex} />
          <View style={styles.actions}>
            <IconButton icon="globe-outline" onPress={() => router.push('/accueil')} accessibilityLabel={t('ui.visiterLeSitePublic')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
            {showNotifications ? (
              <IconButton icon="notifications-outline" onPress={() => router.push('/notifications')} accessibilityLabel={t('ui.notifications')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
            ) : null}
            <IconButton icon="person-outline" onPress={() => router.push(profileRoute as never)} accessibilityLabel={t('ui.profil')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
            <IconButton icon="settings-outline" onPress={() => router.push(settingsRoute as never)} accessibilityLabel={t('ui.parametres_ef8f0')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
          </View>
        </View>
        {/* Titre sur sa propre ligne : jamais tronqué par les boutons (☰, retour, raccourcis).
            L'action principale de l'écran (CTA) se place à droite du titre. */}
        <View style={styles.ligneTitre}>
          <View style={styles.titles}>
            <Text preset="h2" color={COULEUR_ACTIVE} numberOfLines={2}>
              {title}
            </Text>
            {subtitle ? (
              <Text preset="caption" color={COLORS.slateGray} style={styles.subtitle} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {ctaLabel && onCtaPress ? (
            <Pressable
              onPress={onCtaPress}
              accessibilityRole="button"
              accessibilityLabel={ctaLabel}
              style={({ pressed }) => [styles.cta, pressed ? styles.ctaPressed : null]}
            >
              <Ionicons name="add" size={16} color={COLORS.pureWhite} />
              <Text preset="caption" color={COLORS.pureWhite} style={styles.ctaText}>
                {ctaLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <BandeauSynchro />
      </View>
      {authentifie ? <MenuEspace espace={espace} visible={menuOuvert} onFermer={() => setMenuOuvert(false)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Même habillage que la barre du haut publique et la barre basse :
  // fond blanc, filet fin, ombre légère ; SafeArea haute (encoche / barre d'état).
  safe: {
    backgroundColor: COLORS.pureWhite,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightBorder,
    ...Platform.select({ android: { elevation: 8 }, default: { boxShadow: '0 2px 12px rgba(12,30,21,0.08)' } }),
  },
  header: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingBottom: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  ligneTitre: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.xs },
  titles: { flex: 1, gap: 2 },
  flex: { flex: 1 },
  subtitle: { lineHeight: 18 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  cta: {
    minHeight: TACTILE.mobile - 6,
    paddingHorizontal: SPACING.sm,
    borderRadius: RAYON.pilule,
    backgroundColor: COULEUR_ACTIVE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ctaPressed: { opacity: 0.88 },
  ctaText: { fontWeight: '700' },
});
