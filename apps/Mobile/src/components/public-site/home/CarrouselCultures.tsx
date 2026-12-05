import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';

import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';
import { ENCRE } from '@/theme/agrikonnect';
import { RADIUS, SPACING } from '@/theme/space';

import {
  DUREE_TRANSITION_MS,
  ECART_CARTES,
  INTERVALLE_CARROUSEL_MS,
  decalageVertical,
  enRangees,
  positionApresAnimation,
  positionSuivante,
  rangeeAffichee,
  rangeesAvecBoucle,
} from './carrousel-cultures';

export interface CultureCarrousel {
  cle: string;
  libelle: string;
  image: number;
}

/**
 * Carrousel VERTICAL « deux par deux » des cultures (accueil mobile).
 *
 * - fenêtre de la hauteur d'une rangée de 2 cartes côte à côte (overflow masqué) ;
 * - toutes les 2 s, la rangée suivante monte (Animated.timing sur translateY),
 *   en boucle fluide après la 4e rangée ;
 * - pause tant que l'utilisateur appuie ou maintient une carte, reprise ensuite ;
 *   minuterie nettoyée au démontage et quand l'écran perd le focus ;
 * - « Réduire les animations » activé : pas d'animation, les 4 rangées sont
 *   affichées en grille (aucune culture n'est cachée) ;
 * - points de pagination sous le bloc.
 */
export function CarrouselCultures({ cultures, libelleBouton }: { cultures: CultureCarrousel[]; libelleBouton: string }) {
  const rangees = enRangees(cultures);
  const nombre = rangees.length;
  const [hauteur, setHauteur] = useState(0);
  const [rangee, setRangee] = useState(0);
  const [animationsReduites, setAnimationsReduites] = useState(false);
  const translation = useRef(new Animated.Value(0)).current;
  const position = useRef(0);
  const enPause = useRef(false);

  useEffect(() => {
    let actif = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => actif && setAnimationsReduites(v));
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', setAnimationsReduites);
    return () => {
      actif = false;
      abonnement.remove();
    };
  }, []);

  const monter = useCallback(() => {
    const cible = positionSuivante(position.current, nombre);
    setRangee(rangeeAffichee(cible, nombre));
    Animated.timing(translation, {
      toValue: decalageVertical(cible, hauteur),
      duration: DUREE_TRANSITION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      position.current = positionApresAnimation(cible, nombre);
      if (position.current !== cible) translation.setValue(decalageVertical(position.current, hauteur));
    });
    position.current = cible;
  }, [hauteur, nombre, translation]);

  useFocusEffect(
    useCallback(() => {
      if (hauteur <= 0 || nombre < 2 || animationsReduites) return undefined;
      const minuterie = setInterval(() => {
        if (!enPause.current) monter();
      }, INTERVALLE_CARROUSEL_MS);
      return () => clearInterval(minuterie);
    }, [hauteur, nombre, animationsReduites, monter]),
  );

  const suspendre = () => {
    enPause.current = true;
  };
  const reprendre = () => {
    enPause.current = false;
  };

  if (animationsReduites) {
    return (
      <View style={styles.grilleStatique} testID="carrousel-cultures">
        {rangees.map((paire) => (
          <Rangee key={paire.map((c) => c.cle).join('+')} paire={paire} libelleBouton={libelleBouton} />
        ))}
      </View>
    );
  }

  return (
    <View testID="carrousel-cultures">
      <View
        style={[styles.fenetre, hauteur > 0 ? { height: hauteur } : styles.avantMesure]}
        onTouchStart={suspendre}
        onTouchEnd={reprendre}
        onTouchCancel={reprendre}
      >
        <Animated.View style={{ transform: [{ translateY: translation }] }}>
          {rangeesAvecBoucle(rangees).map((paire, index) => (
            <View
              key={`${index}-${paire.map((c) => c.cle).join('+')}`}
              onLayout={index === 0 ? (e) => setHauteur(e.nativeEvent.layout.height) : undefined}
              // La copie de boucle est décorative : masquée aux lecteurs d'écran.
              accessibilityElementsHidden={index >= nombre}
              importantForAccessibility={index >= nombre ? 'no-hide-descendants' : 'auto'}
            >
              <Rangee paire={paire} libelleBouton={libelleBouton} />
            </View>
          ))}
        </Animated.View>
      </View>
      <View style={styles.points} accessibilityLabel={`${rangee + 1} / ${nombre}`}>
        {rangees.map((paire, index) => (
          <View key={paire.map((c) => c.cle).join('+')} style={[styles.point, index === rangee ? styles.pointActif : null]} />
        ))}
      </View>
    </View>
  );
}

/** Une rangée : deux cartes côte à côte, largeur égale. */
function Rangee({ paire, libelleBouton }: { paire: CultureCarrousel[]; libelleBouton: string }) {
  return (
    <View style={styles.rangee}>
      {paire.map((culture) => (
        <CarteCulture key={culture.cle} culture={culture} libelleBouton={libelleBouton} />
      ))}
      {paire.length === 1 ? <View style={styles.carteVide} /> : null}
    </View>
  );
}

function CarteCulture({ culture, libelleBouton }: { culture: CultureCarrousel; libelleBouton: string }) {
  return (
    <View style={styles.carte}>
      <Image source={culture.image} contentFit="cover" style={styles.image} accessibilityLabel={culture.libelle} transition={200} />
      <View style={styles.corps}>
        <Text preset="bodyMedium" color={ENCRE[900]} style={styles.titre} numberOfLines={1}>
          {culture.libelle}
        </Text>
        <PressableScale
          onPress={() => router.push('/farmers' as never)}
          accessibilityRole="button"
          accessibilityLabel={`${libelleBouton} — ${culture.libelle}`}
          style={styles.bouton}
        >
          <Text preset="caption" color={COLORS.forestGreen} style={styles.boutonTexte} numberOfLines={1}>
            {libelleBouton}
          </Text>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fenetre: { overflow: 'hidden' },
  // Avant la mesure de la première rangée : rien d'affiché (pas d'éclair des 4 rangées).
  avantMesure: { opacity: 0 },
  grilleStatique: { gap: ECART_CARTES },
  rangee: { flexDirection: 'row', gap: ECART_CARTES },
  carte: {
    flex: 1,
    backgroundColor: COLORS.pureWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.lightBorder,
    overflow: 'hidden',
  },
  carteVide: { flex: 1 },
  image: { width: '100%', height: 118, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg },
  corps: { padding: SPACING.sm, gap: SPACING.sm },
  titre: { fontWeight: '700' },
  bouton: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.forestGreen,
  },
  boutonTexte: { fontWeight: '700' },
  points: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: SPACING.md },
  point: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.lightBorder },
  pointActif: { width: 18, backgroundColor: COLORS.forestGreen },
});
