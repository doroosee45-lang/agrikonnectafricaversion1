import { useEffect, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { SUPPORTED_LOCALES, useI18n } from '@/i18n';
import { COLORS, DARK } from '@/theme/colors';
import { DURATION, EASE } from '@/theme/motion';
import { LAYOUT, RADIUS, SPACING } from '@/theme/space';
import { useAuthStore } from '@/store/auth';
import { getUserInitialRoute, getUserProfileRoute, resolveActiveContext } from '@/lib/redirects';

import { COULEUR_ACTIVE } from '@/components/navigation/barreBasse';
import { Button, IconButton, PressableScale, Text } from '@/components/ui';

import { Logo, LogoMark } from './Logo';
import { getNavbarLayout } from './navbar-layout';
import { afficherRetourPublic } from './navigationBasse';

export interface NavItem {
  key: string;
  href: string;
  labelKey: 'nav.home' | 'nav.services' | 'nav.markets' | 'nav.projects' | 'nav.farmers' | 'nav.about' | 'nav.tenders' | 'nav.news' | 'nav.contact' | 'ui.donnees';
}

export const PUBLIC_NAV: NavItem[] = [
  { key: 'accueil', href: '/accueil', labelKey: 'nav.home' },
  { key: 'a-propos', href: '/a-propos', labelKey: 'nav.about' },
  { key: 'services', href: '/services', labelKey: 'nav.services' },
  { key: 'farmers', href: '/farmers', labelKey: 'nav.farmers' },
];

/**
 * Barre du HAUT du site public : barre d'application native, pleine largeur,
 * fond blanc, filet fin, sous la barre d'état (SafeArea) — miroir de la barre
 * basse (`BottomNavigation`).
 *
 * Sur mobile et tablette, uniquement l'essentiel : retour ← sur les pages
 * secondaires, logo AgriKonnect Africa, puis actions compactes (Connexion et
 * menu en public ; notifications, profil et menu une fois connecté).
 * Actualités et Contact ne figurent plus ici : ils ont leur onglet en bas.
 */
export function Navbar({
  items = PUBLIC_NAV,
}: {
  items?: NavItem[];
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { t, locale, setLocale } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const isCompact = width < 1280;
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const user = useAuthStore((state) => state.user);
  const retour = afficherRetourPublic(pathname);
  // Écran étroit : le symbole seul, pour garder les actions lisibles (320 px).
  const logoComplet = width >= (retour ? 400 : 360);

  useEffect(() => setMenuOpen(false), [pathname, isCompact]);

  useEffect(() => {
    if (!menuOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [menuOpen]);

  const { barWidth, barLeft, barTop, barHeight, contentTop, paddingLeft, paddingRight, panelMaxHeight } = getNavbarLayout(width, height, insets, LAYOUT, SPACING.sm);

  const revenir = () => (router.canGoBack() ? router.back() : router.navigate('/accueil' as never));

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <View style={[styles.bar, { top: barTop, left: barLeft, width: barWidth, height: barHeight, paddingTop: insets.top, paddingLeft, paddingRight }]}>
        <View style={styles.inner}>
          <View style={styles.identite}>
            {retour ? (
              <IconButton icon="arrow-back" onPress={revenir} accessibilityLabel={t('common.back')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
            ) : null}
            <PressableScale onPress={() => router.navigate('/accueil' as never)} accessibilityRole="link" accessibilityLabel="AgriKonnect Africa">
              {logoComplet ? <Logo size={32} showTagline /> : <LogoMark size={32} />}
            </PressableScale>
          </View>

          {!isCompact ? (
            <View style={styles.links}>
              {items.map((item) => (
                <NavLink
                  key={item.key}
                  label={t(item.labelKey)}
                  active={pathname === item.href || pathname.startsWith(`${item.href}/`)}
                  onPress={() => router.push(item.href as never)}
                />
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            {!isCompact ? <LanguageToggle locale={locale} onChange={setLocale} /> : null}

            {!isCompact ? (
              isAuthenticated ? (
                <Button
                  label={t('ui.retourAMonEspace')}
                  onPress={() => {
                    const etat = useAuthStore.getState();
                    router.push(getUserInitialRoute({ user: etat.user, permissions: etat.permissions }).route);
                  }}
                  variant="primary"
                  size="sm"
                  icon="leaf"
                />
              ) : (
                <>
                  <Button label={t('nav.login')} onPress={() => router.push('/auth/login')} variant="ghost" size="sm" />
                  <Button label={t('nav.signup')} onPress={() => router.push('/auth/register')} variant="primary" size="sm" />
                </>
              )
            ) : (
              <>
                {isAuthenticated ? (
                  <>
                    <IconButton icon="notifications-outline" onPress={() => router.push('/notifications')} accessibilityLabel={t('ui.notifications')} color={COULEUR_ACTIVE} diameter={40} bordered={false} />
                    <IconButton
                      icon="person-circle-outline"
                      onPress={() => router.push(getUserProfileRoute(resolveActiveContext(user).roles) as never)}
                      accessibilityLabel={t('ui.profil')}
                      color={COULEUR_ACTIVE}
                      size={22}
                      diameter={40}
                      bordered={false}
                    />
                  </>
                ) : (
                  <PressableScale onPress={() => router.push('/auth/login')} accessibilityRole="button" style={styles.connexion}>
                    <Text preset="caption" color={COLORS.pureWhite} style={styles.connexionTexte} numberOfLines={1}>{t('nav.login')}</Text>
                  </PressableScale>
                )}
                <PressableScale
                  onPress={() => setMenuOpen((open) => !open)}
                  style={styles.menuToggle}
                  accessibilityRole="button"
                  accessibilityLabel={menuOpen ? t('common.close') : t('nav.menu')}
                  accessibilityState={{ expanded: menuOpen }}
                >
                  <Ionicons name={menuOpen ? 'close' : 'menu'} size={24} color={COULEUR_ACTIVE} />
                </PressableScale>
              </>
            )}
          </View>
        </View>
      </View>

      {menuOpen && isCompact ? (
        <View pointerEvents="box-none" style={[styles.panelPosition, { top: contentTop, left: paddingLeft, right: paddingRight }]}>
          <MobileMenu
            items={items}
            onClose={() => setMenuOpen(false)}
            isAuthenticated={isAuthenticated}
            locale={locale}
            onLocaleChange={setLocale}
            maxHeight={panelMaxHeight}
          />
        </View>
      ) : null}
    </View>
  );
}

function NavLink({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const hover = useSharedValue(0);

  const underline = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(active ? 1 : 0, hover.value) }],
    opacity: active ? 1 : hover.value,
  }));

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="link"
      style={styles.link}
      onHoverIn={() => {
        hover.value = withTiming(1, { duration: DURATION.instant, easing: EASE.out });
      }}
      onHoverOut={() => {
        hover.value = withTiming(0, { duration: DURATION.instant, easing: EASE.out });
      }}
    >
      <Text preset="caption" color={active ? COULEUR_ACTIVE : COLORS.slateGray}>
        {label}
      </Text>
      <Animated.View style={[styles.underline, underline]} />
    </PressableScale>
  );
}

function LanguageToggle({
  locale,
  onChange,
}: {
  locale: 'fr' | 'en';
  onChange: (next: 'fr' | 'en') => void;
}) {
  return (
    <View style={styles.lang}>
      {SUPPORTED_LOCALES.map((item) => {
        const active = item.code === locale;
        return (
          <PressableScale
            key={item.code}
            onPress={() => onChange(item.code)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.langItem, active ? styles.langItemActive : null]}
          >
            <Text preset="overline" color={active ? COLORS.pureWhite : COLORS.slateGray} style={{ fontSize: 10 }}>
              {item.code.toUpperCase()}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

function MobileMenu({
  items,
  onClose,
  isAuthenticated,
  locale,
  onLocaleChange,
  maxHeight,
}: {
  items: NavItem[];
  onClose: () => void;
  isAuthenticated: boolean;
  locale: 'fr' | 'en';
  onLocaleChange: (next: 'fr' | 'en') => void;
  maxHeight: number;
}) {
  const { t } = useI18n();
  const pathname = usePathname();

  const go = (href: string) => {
    onClose();
    router.push(href as never);
  };

  return (
    <Animated.View entering={FadeIn.duration(DURATION.fast)} style={[styles.sheet, { maxHeight }]}>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetLinks}>
          {items.map((item) => (
            <PressableScale key={item.key} onPress={() => go(item.href)} style={styles.sheetLink} accessibilityRole="link" accessibilityState={{ selected: pathname === item.href }}>
              <Text preset="bodyMedium" color={COULEUR_ACTIVE} style={styles.sheetLinkText}>
                {t(item.labelKey)}
              </Text>
            </PressableScale>
          ))}
          {isAuthenticated ? (
            <PressableScale
              style={styles.sheetLink}
              accessibilityRole="link"
              onPress={() => {
                const etat = useAuthStore.getState();
                go(getUserInitialRoute({ user: etat.user, permissions: etat.permissions }).route);
              }}
            >
              <Text preset="bodyMedium" color={COULEUR_ACTIVE} style={styles.sheetLinkText}>{t('ui.retourAMonEspace')}</Text>
            </PressableScale>
          ) : (
            <>
              {/* « Connexion » est déjà dans la barre : le menu propose l'inscription. */}
              <PressableScale style={styles.sheetLink} accessibilityRole="link" onPress={() => go('/auth/register')}>
                <Text preset="bodyMedium" color={COULEUR_ACTIVE} style={styles.sheetLinkText}>{t('nav.signup')}</Text>
              </PressableScale>
            </>
          )}
          <LanguageToggle locale={locale} onChange={onLocaleChange} />
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 1000, elevation: 20 },
  // Miroir de la barre basse : fond blanc, filet fin, ombre légère (vers le bas).
  bar: {
    position: 'absolute',
    zIndex: 1,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightBorder,
    backgroundColor: COLORS.pureWhite,
    ...Platform.select({ android: { elevation: 8 }, default: { boxShadow: '0 2px 12px rgba(12,30,21,0.08)' } }),
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    height: LAYOUT.navbarHeight,
    width: '100%',
    maxWidth: LAYOUT.maxContentWidth,
    alignSelf: 'center',
  },
  identite: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
  links: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  link: { paddingVertical: SPACING.sm, alignItems: 'center', gap: 4 },
  underline: {
    height: 2,
    width: '100%',
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.livingGreen,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  connexion: { height: 36, paddingHorizontal: SPACING.md, borderRadius: RADIUS.pill, backgroundColor: COULEUR_ACTIVE, alignItems: 'center', justifyContent: 'center' },
  connexionTexte: { fontWeight: '700' },
  menuToggle: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill },
  lang: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: COLORS.lightBorder,
    borderRadius: RADIUS.pill,
    padding: 2,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  langItem: { paddingHorizontal: SPACING.sm, paddingVertical: 4, borderRadius: RADIUS.pill },
  langItemActive: { backgroundColor: COULEUR_ACTIVE },
  panelPosition: { position: 'absolute' },
  sheet: {
    backgroundColor: COLORS.pureWhite,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.lightBorder,
    overflow: 'hidden',
    ...Platform.select({ android: { elevation: 8 }, default: { boxShadow: '0 8px 24px rgba(12,30,21,0.12)' } }),
  },
  sheetLinks: { paddingHorizontal: 32, paddingVertical: SPACING.xl, alignItems: 'flex-start' },
  sheetLink: {
    alignSelf: 'stretch',
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 58,
  },
  sheetLinkText: { fontSize: 18, lineHeight: 26 },
});

export const NAVBAR_HEIGHT = LAYOUT.navbarHeight;
export const MOBILE_MENU_EXIT = FadeOut;
export const NAV_DARK_TEXT = DARK.text;
