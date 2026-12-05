import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';

import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';

import {
  COULEUR_ACTIVE,
  COULEUR_INDICATEUR,
  HAUTEUR_BARRE_BASSE,
  LARGEUR_MAX_BARRE,
  margeSecuriteBarre,
  texteBadge,
} from './barreBasse';

type NomIcone = keyof typeof Ionicons.glyphMap;

export interface OngletBarreBasse {
  cle: string;
  libelle: string;
  /** Icône contour (inactif) et pleine (actif). */
  icone: string;
  iconeActive: string;
  actif: boolean;
  badge?: number;
  onPress: () => void;
  /** `tab` pour une destination, `button` pour une action (Menu). */
  role?: 'tab' | 'button';
}

/**
 * Rendu COMMUN de toutes les barres de navigation basses Mobile (public,
 * espaces connectés, producteur, messagerie) : fond blanc, filet supérieur,
 * ombre légère, icônes 22, libellés 11, onglet actif vert forêt #1B4332 avec
 * indicateur or #D6A64F, marge SafeArea Android/iOS sous les onglets.
 *
 * Dans le flux de mise en page : le contenu au-dessus n'est jamais masqué.
 * Clavier ouvert (recherche, formulaire) : la barre s'efface pour laisser la
 * place à la saisie.
 */
export function BarreOngletsBasse({ onglets, testID, children }: { onglets: OngletBarreBasse[]; testID?: string; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const clavierVisible = useKeyboardState((etat) => etat.isVisible);
  if (clavierVisible) return <>{children}</>;

  return (
    <View style={[styles.barre, { paddingBottom: margeSecuriteBarre(insets.bottom) }]} testID={testID}>
      <View accessibilityRole="tablist" style={styles.rangee}>
        {onglets.map((onglet) => {
          const couleur = onglet.actif ? COULEUR_ACTIVE : COLORS.slateGray;
          const badge = texteBadge(onglet.badge);
          return (
            <PressableScale
              key={onglet.cle}
              accessibilityRole={onglet.role ?? 'tab'}
              accessibilityLabel={badge ? `${onglet.libelle}, ${badge}` : onglet.libelle}
              accessibilityState={{ selected: onglet.actif }}
              onPress={onglet.onPress}
              style={styles.onglet}
            >
              <View style={[styles.indicateur, onglet.actif ? styles.indicateurActif : null]} />
              <View>
                <Ionicons name={(onglet.actif ? onglet.iconeActive : onglet.icone) as NomIcone} size={22} color={couleur} />
                {badge ? (
                  <View style={styles.badge}>
                    <Text preset="caption" color={COLORS.pureWhite} style={styles.badgeTexte}>{badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text preset="caption" color={couleur} style={[styles.libelle, onglet.actif ? styles.libelleActif : null]} numberOfLines={1}>
                {onglet.libelle}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: {
    backgroundColor: COLORS.pureWhite,
    borderTopWidth: 1,
    borderTopColor: COLORS.lightBorder,
    paddingHorizontal: 4,
    ...Platform.select({ android: { elevation: 8 }, default: { boxShadow: '0 -2px 12px rgba(12,30,21,0.08)' } }),
  },
  rangee: { flexDirection: 'row', alignItems: 'stretch', alignSelf: 'center', width: '100%', maxWidth: LARGEUR_MAX_BARRE, minHeight: HAUTEUR_BARRE_BASSE },
  onglet: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4, paddingBottom: 6, minWidth: 0 },
  indicateur: { width: 28, height: 3, borderRadius: 2, marginBottom: 4, backgroundColor: 'transparent' },
  indicateurActif: { backgroundColor: COULEUR_INDICATEUR },
  libelle: { fontSize: 11, fontWeight: '500', textAlign: 'center' },
  libelleActif: { fontWeight: '700' },
  badge: { position: 'absolute', top: -4, right: -10, backgroundColor: COLORS.error, borderRadius: 8, minWidth: 16, height: 16, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeTexte: { fontSize: 10, fontWeight: '700', lineHeight: 12 },
});
