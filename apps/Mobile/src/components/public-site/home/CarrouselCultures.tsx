import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';

import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';
import { ENCRE } from '@/theme/agrikonnect';
import { RADIUS, SPACING } from '@/theme/space';

import { ECART_CARTES, INTERVALLE_CARROUSEL_MS, enPages, largeurCarte, pageDuDecalage, pageSuivante } from './carrousel-cultures';

export interface CultureCarrousel {
  cle: string;
  libelle: string;
  image: number;
}

/**
 * Carrousel horizontal « deux par deux » des cultures (accueil mobile).
 *
 * - 2 cartes côte à côte par page, pagination par page entière ;
 * - défilement automatique toutes les 2 s, en boucle ; en pause pendant un
 *   toucher ou un glissement, repris ensuite ; arrêté hors de l'écran (focus)
 *   et quand « Réduire les animations » est activé (accessibilité) ;
 * - points de pagination sous le carrousel.
 */
export function CarrouselCultures({ cultures, libelleBouton }: { cultures: CultureCarrousel[]; libelleBouton: string }) {
  const pages = enPages(cultures);
  const liste = useRef<FlatList<CultureCarrousel[]>>(null);
  const [largeur, setLargeur] = useState(0);
  const [page, setPage] = useState(0);
  const pageRef = useRef(0);
  const enPause = useRef(false);
  const [animationsReduites, setAnimationsReduites] = useState(false);

  useEffect(() => {
    let actif = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => actif && setAnimationsReduites(v));
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', setAnimationsReduites);
    return () => {
      actif = false;
      abonnement.remove();
    };
  }, []);

  const allerA = useCallback((cible: number) => {
    pageRef.current = cible;
    setPage(cible);
    liste.current?.scrollToOffset({ offset: cible * largeur, animated: true });
  }, [largeur]);

  // Défilement automatique : seulement quand l'écran a le focus ; minuterie toujours nettoyée.
  useFocusEffect(
    useCallback(() => {
      if (largeur <= 0 || pages.length < 2 || animationsReduites) return undefined;
      const minuterie = setInterval(() => {
        if (!enPause.current) allerA(pageSuivante(pageRef.current, pages.length));
      }, INTERVALLE_CARROUSEL_MS);
      return () => clearInterval(minuterie);
    }, [largeur, pages.length, animationsReduites, allerA]),
  );

  const suspendre = () => {
    enPause.current = true;
  };
  const reprendre = () => {
    enPause.current = false;
  };
  const surFinDeDefilement = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const cible = pageDuDecalage(e.nativeEvent.contentOffset.x, largeur, pages.length);
    pageRef.current = cible;
    setPage(cible);
    reprendre();
  };

  const carte = largeurCarte(largeur);

  return (
    <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)} testID="carrousel-cultures">
      {largeur > 0 ? (
        <FlatList
          ref={liste}
          data={pages}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(paire) => paire.map((c) => c.cle).join('+')}
          getItemLayout={(_, index) => ({ length: largeur, offset: largeur * index, index })}
          onTouchStart={suspendre}
          onScrollBeginDrag={suspendre}
          onScrollEndDrag={reprendre}
          onTouchEnd={reprendre}
          onMomentumScrollEnd={surFinDeDefilement}
          renderItem={({ item: paire }) => (
            <View style={[styles.page, { width: largeur, gap: ECART_CARTES }]}>
              {paire.map((culture) => (
                <CarteCulture key={culture.cle} culture={culture} largeur={carte} libelleBouton={libelleBouton} />
              ))}
            </View>
          )}
        />
      ) : null}
      <View style={styles.points} accessibilityRole="adjustable" accessibilityLabel={`${page + 1} / ${pages.length}`}>
        {pages.map((paire, index) => (
          <View key={paire.map((c) => c.cle).join('+')} style={[styles.point, index === page ? styles.pointActif : null]} />
        ))}
      </View>
    </View>
  );
}

function CarteCulture({ culture, largeur, libelleBouton }: { culture: CultureCarrousel; largeur: number; libelleBouton: string }) {
  return (
    <View style={[styles.carte, { width: largeur }]}>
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
  page: { flexDirection: 'row' },
  carte: {
    backgroundColor: COLORS.pureWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.lightBorder,
    overflow: 'hidden',
  },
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
