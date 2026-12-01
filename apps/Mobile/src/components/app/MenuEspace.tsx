import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import Animated, { SlideInLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { canShowFarmerNavigation } from '@/lib/farmer-navigation';
import { resolveActiveContext } from '@/lib/redirects';
import { carteEtat, ESPACES_MOBILE, menuPour, type IdEspace } from '@/lib/space-nav';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

/** Largeur du tiroir : celle du Web (300 px, au plus 86 % de l'écran). */
export const LARGEUR_TIROIR = 300;

/**
 * Menu d'espace MOBILE = barre latérale Web du même espace (lib/space-nav.ts) :
 * mêmes groupes, mêmes entrées, même ordre, mêmes sous-entrées, mêmes règles
 * d'affichage selon les droits (admin : `menuPour`, producteur :
 * `canShowFarmerNavigation`). Comme sur le Web (mobile et tablette), c'est un
 * TIROIR qui glisse depuis la GAUCHE, fermé par ✕, par le fond ou par le
 * bouton retour. Ouvert depuis le bouton ☰ en haut à gauche de l'en-tête et
 * depuis « Menu » dans la barre du bas. Les droits restent vérifiés par le serveur.
 * Comme le Web : l'ACTION de l'espace (bouton vert d'en-tête : « Gérer les
 * comptes », « Nouvelle parcelle », « Inviter un membre ») en tête, et la carte
 * d'état du dossier (complétude / vérification) en bas.
 */
export function MenuEspace({ espace, visible, onFermer }: { espace: IdEspace; visible: boolean; onFermer: () => void }) {
  const { t, locale } = useI18n();
  const fr = locale !== 'en';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const chemin = usePathname();
  const user = useAuthStore((s) => s.user);
  const permissions = useAuthStore((s) => s.permissions);
  const completude = useAuthStore((s) => s.completeness);
  const base = ESPACES_MOBILE.find((e) => e.id === espace);
  if (!base) return null;
  const roles = resolveActiveContext(user).roles;
  const def = menuPour(
    base,
    permissions,
    espace === 'farmer' ? (route) => !route.startsWith('/farmer') || route === '/farmer' || canShowFarmerNavigation(route, roles, permissions) : undefined,
  );
  const aller = (route: string) => {
    onFermer();
    router.push(route as never);
  };
  const texte = (x: { fr: string; en: string }) => (fr ? x.fr : x.en);
  const carte = carteEtat(user, completude, espace);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onFermer} statusBarTranslucent>
      <View style={styles.voile}>
        <Animated.View
          entering={SlideInLeft.duration(260)}
          style={[
            styles.tiroir,
            { width: Math.min(LARGEUR_TIROIR, width * 0.86), paddingTop: insets.top + SPACING.sm, paddingBottom: insets.bottom + SPACING.md },
          ]}
          accessibilityViewIsModal
          accessibilityLabel={fr ? 'Menu de l’espace' : 'Space menu'}
        >
          <View style={styles.entete}>
            <Text preset="h3" color={COLORS.forestGreen} style={styles.flex}>{texte(def.titre)}</Text>
            <IconButton icon="close" onPress={onFermer} accessibilityLabel={fr ? 'Fermer le menu' : 'Close menu'} />
          </View>
          {def.cta ? (
            <Pressable
              onPress={() => aller(def.cta!.route)}
              accessibilityRole="button"
              accessibilityLabel={texte(def.cta.libelle)}
              style={({ pressed }) => [styles.cta, pressed && styles.ctaAppuye]}
            >
              <Ionicons name="add" size={18} color={COLORS.pureWhite} />
              <Text preset="bodyMedium" color={COLORS.pureWhite} style={styles.ctaTexte}>{texte(def.cta.libelle)}</Text>
            </Pressable>
          ) : null}
          <ScrollView contentContainerStyle={styles.liste} showsVerticalScrollIndicator={false}>
            {def.groupes.map((groupe) => (
              <View key={groupe.titre.fr} style={styles.groupe}>
                <Text preset="caption" color={COLORS.slateGray} style={styles.titreGroupe}>{texte(groupe.titre).toUpperCase()}</Text>
                {groupe.items.map((item) => (
                  <View key={item.route + item.libelle.fr}>
                    <Pressable
                      onPress={() => aller(item.route)}
                      accessibilityRole="link"
                      accessibilityState={{ selected: chemin === item.route }}
                      style={({ pressed }) => [styles.ligne, chemin === item.route && styles.actif, pressed && styles.appuye]}
                    >
                      <Ionicons name={(item.icone ?? 'ellipse-outline') as keyof typeof Ionicons.glyphMap} size={20} color={COLORS.forestGreen} />
                      <Text preset="bodyMedium" color={COLORS.textPrimary} style={styles.flex}>{texte(item.libelle)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={COLORS.slateGray} />
                    </Pressable>
                    {(item.enfants ?? [])
                      .filter((enfant) => enfant.route !== item.route)
                      .map((enfant) => (
                        <Pressable
                          key={enfant.route}
                          onPress={() => aller(enfant.route)}
                          accessibilityRole="link"
                          accessibilityState={{ selected: chemin === enfant.route }}
                          style={({ pressed }) => [styles.sousLigne, chemin === enfant.route && styles.actif, pressed && styles.appuye]}
                        >
                          <Text preset="bodySm" color={COLORS.textPrimary}>{texte(enfant.libelle)}</Text>
                        </Pressable>
                      ))}
                  </View>
                ))}
              </View>
            ))}
            {carte ? (
              <View style={[styles.carte, carte.verifie && styles.carteVerifiee]}>
                <View style={styles.carteTitre}>
                  <Ionicons name={carte.verifie ? 'shield-checkmark' : 'shield-outline'} size={18} color={COLORS.forestGreen} />
                  <Text preset="bodyMedium" color={COLORS.textPrimary} style={styles.flex}>{t(carte.titre.cle as never, carte.titre.params)}</Text>
                </View>
                <Text preset="caption" color={COLORS.slateGray}>
                  {t(carte.description.cle as never, carte.description.params ?? (carte.verifie ? { name: t('ui.activeOrganisationLabel') } : undefined))}
                </Text>
                <Pressable onPress={() => aller(carte.route)} accessibilityRole="link" style={({ pressed }) => [styles.carteLien, pressed && styles.appuye]}>
                  <Text preset="caption" color={COLORS.forestGreen} style={styles.ctaTexte}>{t(carte.bouton as never)}</Text>
                  <Ionicons name="chevron-forward" size={14} color={COLORS.forestGreen} />
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        </Animated.View>
        {/* Fond assombri à droite du tiroir : le toucher ferme le menu. */}
        <Pressable style={styles.flex} onPress={onFermer} accessibilityRole="button" accessibilityLabel={fr ? 'Fermer le menu' : 'Close menu'} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  voile: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(12,30,21,0.45)' },
  tiroir: {
    height: '100%',
    backgroundColor: COLORS.pureWhite,
    borderTopRightRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  entete: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingBottom: SPACING.xs },
  liste: { gap: SPACING.md, paddingBottom: SPACING.md },
  groupe: { gap: 2 },
  titreGroupe: { letterSpacing: 0.6, marginBottom: SPACING.xs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.md, paddingHorizontal: SPACING.sm, borderRadius: RADIUS.lg },
  sousLigne: { paddingVertical: SPACING.sm, paddingLeft: 52, paddingRight: SPACING.sm, borderRadius: RADIUS.md },
  actif: { backgroundColor: '#E6F3EC' },
  appuye: { backgroundColor: '#F2F8F4' },
  flex: { flex: 1 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.xs, minHeight: 44, borderRadius: RADIUS.lg, backgroundColor: COLORS.forestGreen },
  ctaAppuye: { opacity: 0.88 },
  ctaTexte: { fontWeight: '700' },
  carte: { gap: SPACING.xs, padding: SPACING.md, borderRadius: RADIUS.lg, backgroundColor: '#FBF6EA', borderWidth: 1, borderColor: '#EFE3C4' },
  carteVerifiee: { backgroundColor: '#E6F3EC', borderColor: '#CFE7D9' },
  carteTitre: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  carteLien: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 },
});
