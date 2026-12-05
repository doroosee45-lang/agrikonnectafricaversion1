import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import { COULEUR_ACTIVE, COULEUR_INDICATEUR } from '@/components/navigation/barreBasse';
import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

import { INTERVALLE_OPPORTUNITES_MS } from './carrousel-horizontal';
import { CarrouselHorizontal } from './CarrouselHorizontal';

export interface OpportuniteCarrousel {
  profil: string;
  titre: string;
  description: string;
  image: number;
}

/**
 * Carrousel HORIZONTAL classique des opportunités (accueil mobile) : une carte
 * pleine largeur par vue, suivante toutes les 5 s (CarrouselHorizontal).
 *
 * Charte AgriKonnect : titre et bouton vert forêt #1B4332, filet or #D6A64F.
 * Action inchangée : la carte (ou « Commencer ») ouvre `/opportunites?profil=<profil>`.
 */
export function CarrouselOpportunites({ opportunites, libelleBouton }: { opportunites: OpportuniteCarrousel[]; libelleBouton: string }) {
  return (
    <CarrouselHorizontal
      testID="carrousel-opportunites"
      elements={opportunites}
      cle={(o) => o.profil}
      parPage={1}
      intervalleMs={INTERVALLE_OPPORTUNITES_MS}
      rendreCarte={(opportunite) => <CarteOpportunite opportunite={opportunite} libelleBouton={libelleBouton} />}
    />
  );
}

function CarteOpportunite({ opportunite, libelleBouton }: { opportunite: OpportuniteCarrousel; libelleBouton: string }) {
  const ouvrir = () => router.push(`/opportunites?profil=${opportunite.profil}` as never);
  return (
    <PressableScale onPress={ouvrir} accessibilityRole="link" accessibilityLabel={opportunite.titre} style={styles.carte}>
      <Image source={opportunite.image} contentFit="cover" style={styles.image} accessibilityIgnoresInvertColors transition={200} />
      <View style={styles.filetOr} />
      <View style={styles.corps}>
        <Text preset="h3" color={COULEUR_ACTIVE} style={styles.titre} numberOfLines={2}>
          {opportunite.titre}
        </Text>
        <Text preset="bodySm" color={COLORS.slateGray} style={styles.description} numberOfLines={3}>
          {opportunite.description}
        </Text>
        <PressableScale onPress={ouvrir} accessibilityRole="button" accessibilityLabel={`${libelleBouton} — ${opportunite.titre}`} style={styles.bouton}>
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
  titre: { fontWeight: '700' },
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
