import { useCallback } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, usePathname } from 'expo-router';

import { PressableScale, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme/colors';

import { signalerBarrePublique } from './barrePubliqueActive';
import { COULEUR_ACTIVE, COULEUR_INDICATEUR, HAUTEUR_BARRE_BASSE, ONGLETS_PUBLICS, ongletActif } from './navigationBasse';

/**
 * Barre de navigation BASSE des écrans publics (montée par PublicShell, sous la
 * zone défilante : elle reste fixe et ne masque jamais le contenu). La barre du
 * haut (Navbar) est conservée.
 *
 * Cinq accès directs : Accueil, Exploitations, Actualités, Tracer un lot,
 * Contact. Onglet actif : vert forêt avec indicateur or. La marge de sécurité
 * basse (gestes Android, barre d'accueil iOS) est ajoutée sous les onglets.
 */
export function BottomNavigation() {
  const { locale } = useI18n();
  const insets = useSafeAreaInsets();
  const chemin = usePathname();
  const actif = ongletActif(chemin);

  // Tant que cet écran a le focus, la barre de l'espace connecté s'efface (pas de double barre).
  useFocusEffect(useCallback(() => signalerBarrePublique(), []));

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.barre, { paddingBottom: Math.max(insets.bottom, 6) }]}
      testID="navigation-basse-publique"
    >
      {ONGLETS_PUBLICS.map((onglet) => {
        const selectionne = onglet.cle === actif;
        const libelle = locale === 'en' ? onglet.libelle.en : onglet.libelle.fr;
        return (
          <PressableScale
            key={onglet.cle}
            accessibilityRole="tab"
            accessibilityLabel={libelle}
            accessibilityState={{ selected: selectionne }}
            onPress={() => {
              if (!selectionne || chemin !== onglet.route) router.navigate(onglet.route as never);
            }}
            style={styles.onglet}
          >
            <View style={[styles.indicateur, selectionne ? styles.indicateurActif : null]} />
            <Ionicons
              name={(selectionne ? onglet.iconeActive : onglet.icone) as keyof typeof Ionicons.glyphMap}
              size={22}
              color={selectionne ? COULEUR_ACTIVE : COLORS.slateGray}
            />
            <Text
              preset="caption"
              color={selectionne ? COULEUR_ACTIVE : COLORS.slateGray}
              style={[styles.libelle, selectionne ? styles.libelleActif : null]}
              numberOfLines={1}
            >
              {libelle}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: HAUTEUR_BARRE_BASSE,
    paddingHorizontal: 4,
    backgroundColor: COLORS.pureWhite,
    borderTopWidth: 1,
    borderTopColor: COLORS.lightBorder,
    ...Platform.select({ android: { elevation: 8 }, default: { boxShadow: '0 -2px 12px rgba(12,30,21,0.08)' } }),
  },
  onglet: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4, paddingBottom: 6, minWidth: 0 },
  indicateur: { width: 28, height: 3, borderRadius: 2, marginBottom: 4, backgroundColor: 'transparent' },
  indicateurActif: { backgroundColor: COULEUR_INDICATEUR },
  libelle: { fontSize: 11, fontWeight: '500', textAlign: 'center' },
  libelleActif: { fontWeight: '700' },
});
