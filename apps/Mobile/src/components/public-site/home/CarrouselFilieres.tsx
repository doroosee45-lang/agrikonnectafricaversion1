import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';

import { PressableScale, Text } from '@/components/ui';
import { COLORS } from '@/theme/colors';
import { ENCRE } from '@/theme/agrikonnect';
import { RADIUS, SPACING } from '@/theme/space';

import { ECART_PAGE, INTERVALLE_FILIERES_MS, enPages, largeurCarte, pageDuDecalage, pageSuivante } from './carrousel-horizontal';

export interface FiliereCarrousel {
  slug: string;
  titre: string;
  description: string;
  image: number;
}

/**
 * Carrousel HORIZONTAL « deux par deux » des filières (accueil mobile).
 *
 * - 2 cartes côte à côte par page (FlatList horizontale, pagination par page) ;
 * - défilement automatique toutes les 4 s, en boucle ; pause pendant un toucher
 *   ou un glissement, reprise ensuite ; minuterie nettoyée au démontage et hors
 *   focus ; pas d'auto-défilement si « Réduire les animations » est activé
 *   (le glissement manuel reste possible) ;
 * - points de pagination sous le carrousel.
 *
 * Navigation inchangée : une carte (ou son bouton « Explorer ») ouvre `/filieres/<slug>`.
 */
export function CarrouselFilieres({ filieres, libelleBouton }: { filieres: FiliereCarrousel[]; libelleBouton: string }) {
  const pages = enPages(filieres);
  const liste = useRef<FlatList<FiliereCarrousel[]>>(null);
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

  useFocusEffect(
    useCallback(() => {
      if (largeur <= 0 || pages.length < 2 || animationsReduites) return undefined;
      const minuterie = setInterval(() => {
        if (!enPause.current) allerA(pageSuivante(pageRef.current, pages.length));
      }, INTERVALLE_FILIERES_MS);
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
    <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)} testID="carrousel-filieres">
      {largeur > 0 ? (
        <FlatList
          ref={liste}
          data={pages}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(paire) => paire.map((f) => f.slug).join('+')}
          getItemLayout={(_, index) => ({ length: largeur, offset: largeur * index, index })}
          onTouchStart={suspendre}
          onScrollBeginDrag={suspendre}
          onScrollEndDrag={reprendre}
          onTouchEnd={reprendre}
          onMomentumScrollEnd={surFinDeDefilement}
          renderItem={({ item: paire }) => (
            <View style={[styles.page, { width: largeur, gap: ECART_PAGE }]}>
              {paire.map((filiere) => (
                <CarteFiliere key={filiere.slug} filiere={filiere} largeur={carte} libelleBouton={libelleBouton} />
              ))}
            </View>
          )}
        />
      ) : null}
      <View style={styles.points} accessibilityLabel={`${page + 1} / ${pages.length}`}>
        {pages.map((paire, index) => (
          <View key={paire.map((f) => f.slug).join('+')} style={[styles.point, index === page ? styles.pointActif : null]} />
        ))}
      </View>
    </View>
  );
}

function CarteFiliere({ filiere, largeur, libelleBouton }: { filiere: FiliereCarrousel; largeur: number; libelleBouton: string }) {
  const ouvrir = () => router.push(`/filieres/${filiere.slug}` as never);
  return (
    <PressableScale onPress={ouvrir} accessibilityRole="link" accessibilityLabel={filiere.titre} style={[styles.carte, { width: largeur }]}>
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
  page: { flexDirection: 'row', alignItems: 'stretch' },
  carte: {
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
  points: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: SPACING.md },
  point: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.lightBorder },
  pointActif: { width: 18, backgroundColor: COLORS.forestGreen },
});
