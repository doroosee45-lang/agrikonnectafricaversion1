import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { Card, PressableScale, Text } from '@/components/ui';
import { COLORS, TINTS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';
import { TERRE } from '@/theme/agrikonnect';

/** Visuel de repli AGRIKONNECT AFRICA (même image que le Web). */
export const IMAGE_REPLI_AGRICOLE = require('../../../assets/hero/champs-manioc.jpg');

/** Images locales des cultures (accueil : visuel d'une exploitation selon sa 1re culture). */
export const IMAGES_CULTURES: Record<string, ImageSourcePropType> = {
  manioc: require('../../../assets/cultures/manioc.jpg'),
  mais: require('../../../assets/cultures/mais.jpg'),
  riz: require('../../../assets/cultures/riz.jpg'),
  arachide: require('../../../assets/cultures/arachide.jpg'),
  plantain: require('../../../assets/cultures/bananier.jpg'),
  cacao: require('../../../assets/cultures/cacao.jpg'),
  cafe: require('../../../assets/cultures/cafe.jpg'),
  legumes: require('../../../assets/cultures/haricot.jpg'),
};

export interface CartePhotoProps {
  /** URL distante (https) ou image locale (`require`). */
  image?: string | ImageSourcePropType | null;
  alt: string;
  titre: string;
  resume?: string | null;
  lignesResume?: number;
  libelleBouton: string;
  onPress: () => void;
  numero?: number;
}

/**
 * Carte photo au style EXACT des cartes de la page Services (`app/services`) :
 * photo pleine hauteur, dégradé vert sombre, titre, résumé et bouton terre en
 * surimpression. Partagée par les actualités et les exploitations de l'accueil
 * (parité Web `CartePhoto`).
 */
export function CartePhoto({ image, alt, titre, resume, lignesResume = 3, libelleBouton, onPress, numero }: CartePhotoProps) {
  const [enErreur, setEnErreur] = useState(false);
  const source = !image || enErreur ? IMAGE_REPLI_AGRICOLE : typeof image === 'string' ? { uri: image } : image;
  return (
    <Card tone="white" style={styles.card}>
      <View style={styles.photo}>
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessibilityLabel={alt}
          transition={200}
          onError={() => setEnErreur(true)}
        />
        <LinearGradient colors={['rgba(8, 39, 28, 0.02)', 'rgba(8, 39, 28, 0.82)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
        {numero !== undefined ? (
          <View style={styles.badge}>
            <Text preset="caption" color={COLORS.pureWhite}>{String(numero).padStart(2, '0')}</Text>
          </View>
        ) : null}
        <View style={styles.copy}>
          <Text preset="h3" color={COLORS.pureWhite} style={styles.titre} accessibilityRole="header">{titre}</Text>
          {resume ? (
            <Text preset="bodySm" color="rgba(255,255,255,0.94)" numberOfLines={lignesResume} style={styles.resume}>{resume}</Text>
          ) : null}
          <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${libelleBouton} — ${titre}`} style={styles.bouton}>
            <Text preset="button" color={COLORS.pureWhite} style={styles.boutonLibelle}>{libelleBouton}</Text>
            <Text preset="button" color={COLORS.pureWhite} style={styles.boutonFleche}>→</Text>
          </PressableScale>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, padding: 0, overflow: 'hidden', alignItems: 'stretch' },
  photo: {
    width: '100%',
    height: 390,
    justifyContent: 'flex-end',
    padding: SPACING.md,
    overflow: 'hidden',
    backgroundColor: TINTS.forestGreenBg,
  },
  badge: {
    position: 'absolute',
    top: SPACING.sm,
    left: SPACING.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(10, 52, 36, 0.82)',
  },
  copy: { gap: SPACING.sm },
  titre: { fontSize: 19, lineHeight: 24, fontFamily: 'serif' },
  resume: { lineHeight: 20 },
  bouton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 26,
    borderRadius: RADIUS.pill,
    backgroundColor: TERRE[600],
    marginTop: SPACING.xs,
  },
  boutonLibelle: { fontSize: 16, fontWeight: '700' },
  boutonFleche: { fontSize: 20, fontWeight: '600', lineHeight: 22 },
});
