import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { COULEUR_ACTIVE, COULEUR_INDICATEUR } from '@/components/navigation/barreBasse';
import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

/**
 * Carte PLEINE LARGEUR des carrousels « une carte à la fois » de l'accueil mobile
 * (Opportunités, Services). Charte AgriKonnect : titre et bouton vert forêt
 * #1B4332, filet or #D6A64F, coins arrondis. La carte et son bouton déclenchent
 * la même action (`onPress`).
 */
export function CartePleineLargeur({
  image,
  icone,
  titre,
  description,
  libelleBouton,
  onPress,
}: {
  image: number;
  icone?: keyof typeof Ionicons.glyphMap;
  titre: string;
  description: string;
  libelleBouton: string;
  onPress: () => void;
}) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="link" accessibilityLabel={titre} style={styles.carte}>
      <Image source={image} contentFit="cover" style={styles.image} accessibilityIgnoresInvertColors transition={200} />
      <View style={styles.filetOr} />
      <View style={styles.corps}>
        <View style={styles.tete}>
          {icone ? (
            <View style={styles.pastille}>
              <Ionicons name={icone} size={20} color={COULEUR_ACTIVE} />
            </View>
          ) : null}
          <Text preset="h3" color={COULEUR_ACTIVE} style={styles.titre} numberOfLines={2}>
            {titre}
          </Text>
        </View>
        <Text preset="bodySm" color={COLORS.slateGray} style={styles.description} numberOfLines={3}>
          {description}
        </Text>
        <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${libelleBouton} — ${titre}`} style={styles.bouton}>
          <Text preset="caption" color={COLORS.pureWhite} style={styles.boutonTexte} numberOfLines={1}>
            {libelleBouton}
          </Text>
        </PressableScale>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  carte: {
    flex: 1,
    backgroundColor: COLORS.pureWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.lightBorder,
    overflow: 'hidden',
  },
  image: { width: '100%', height: 160, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg },
  filetOr: { height: 3, backgroundColor: COULEUR_INDICATEUR },
  corps: { padding: SPACING.md, gap: SPACING.sm },
  tete: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  pastille: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COULEUR_INDICATEUR,
  },
  titre: { flex: 1, fontWeight: '700' },
  description: { lineHeight: 20 },
  bouton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.xs,
    borderRadius: RADIUS.pill,
    backgroundColor: COULEUR_ACTIVE,
  },
  boutonTexte: { fontWeight: '700' },
});
