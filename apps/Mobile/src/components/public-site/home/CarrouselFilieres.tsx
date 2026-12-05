import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';
import { ENCRE } from '@/theme/agrikonnect';
import { RADIUS, SPACING } from '@/theme/space';

import { CARTES_PAR_PAGE, INTERVALLE_FILIERES_MS } from './carrousel-horizontal';
import { CarrouselHorizontal } from './CarrouselHorizontal';

export interface FiliereCarrousel {
  slug: string;
  titre: string;
  description: string;
  image: number;
}

/**
 * Carrousel HORIZONTAL « deux par deux » des filières (accueil mobile) :
 * 2 cartes côte à côte par page, page suivante toutes les 4 s (CarrouselHorizontal).
 *
 * Navigation inchangée : une carte (ou son bouton « Explorer ») ouvre `/filieres/<slug>`.
 */
export function CarrouselFilieres({ filieres, libelleBouton }: { filieres: FiliereCarrousel[]; libelleBouton: string }) {
  return (
    <CarrouselHorizontal
      testID="carrousel-filieres"
      elements={filieres}
      cle={(f) => f.slug}
      parPage={CARTES_PAR_PAGE}
      intervalleMs={INTERVALLE_FILIERES_MS}
      rendreCarte={(filiere) => <CarteFiliere filiere={filiere} libelleBouton={libelleBouton} />}
    />
  );
}

function CarteFiliere({ filiere, libelleBouton }: { filiere: FiliereCarrousel; libelleBouton: string }) {
  const ouvrir = () => router.push(`/filieres/${filiere.slug}` as never);
  return (
    <PressableScale onPress={ouvrir} accessibilityRole="link" accessibilityLabel={filiere.titre} style={styles.carte}>
      <Image source={filiere.image} contentFit="cover" style={styles.image} accessibilityIgnoresInvertColors transition={200} />
      <View style={styles.corps}>
        <Text preset="bodyMedium" color={ENCRE[900]} style={styles.titre} numberOfLines={1}>
          {filiere.titre}
        </Text>
        <Text preset="caption" color={COLORS.slateGray} style={styles.description} numberOfLines={3}>
          {filiere.description}
        </Text>
        <PressableScale onPress={ouvrir} accessibilityRole="button" accessibilityLabel={`${libelleBouton} — ${filiere.titre}`} style={styles.bouton}>
          <Text preset="caption" color={COLORS.forestGreen} style={styles.boutonTexte} numberOfLines={1}>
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
  image: { width: '100%', height: 118, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg },
  corps: { flex: 1, padding: SPACING.sm, gap: SPACING.xs },
  titre: { fontWeight: '700' },
  description: { lineHeight: 17, flexGrow: 1 },
  bouton: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.xs,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.forestGreen,
  },
  boutonTexte: { fontWeight: '700' },
});
