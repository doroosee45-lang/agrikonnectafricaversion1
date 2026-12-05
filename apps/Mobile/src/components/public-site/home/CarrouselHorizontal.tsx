import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, FlatList, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { COULEUR_ACTIVE } from '@/components/navigation/barreBasse';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

import { ECART_PAGE, enPages, largeurCarte, pageDuDecalage, pageSuivante } from './carrousel-horizontal';

/**
 * Carrousel HORIZONTAL auto-défilant de l'accueil mobile (« Filières »,
 * « Opportunités ») :
 * - `parPage` cartes côte à côte par page (FlatList horizontale paginée) ;
 * - page suivante toutes les `intervalleMs`, en boucle ; pause pendant un
 *   toucher ou un glissement, reprise ensuite ; minuterie nettoyée au démontage
 *   et hors focus ; pas d'auto-défilement si « Réduire les animations » est
 *   activé (le glissement manuel reste possible) ;
 * - points de pagination sous le carrousel.
 */
export function CarrouselHorizontal<T>({
  elements,
  cle,
  parPage,
  intervalleMs,
  rendreCarte,
  testID,
}: {
  elements: readonly T[];
  cle: (element: T) => string;
  parPage: number;
  intervalleMs: number;
  /** Rend une carte ; `largeur` = largeur exacte de la carte dans la page. */
  rendreCarte: (element: T, largeur: number) => ReactNode;
  testID?: string;
}) {
  const pages = enPages(elements, parPage);
  const liste = useRef<FlatList<T[]>>(null);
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
      }, intervalleMs);
      return () => clearInterval(minuterie);
    }, [largeur, pages.length, animationsReduites, allerA, intervalleMs]),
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

  const carte = largeurCarte(largeur, parPage);
  const clePage = (page: T[]) => page.map(cle).join('+');

  return (
    <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)} testID={testID}>
      {largeur > 0 ? (
        <FlatList
          ref={liste}
          data={pages}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={clePage}
          getItemLayout={(_, index) => ({ length: largeur, offset: largeur * index, index })}
          onTouchStart={suspendre}
          onScrollBeginDrag={suspendre}
          onScrollEndDrag={reprendre}
          onTouchEnd={reprendre}
          onMomentumScrollEnd={surFinDeDefilement}
          renderItem={({ item }) => (
            <View style={[styles.page, { width: largeur, gap: ECART_PAGE }]}>
              {item.map((element) => (
                <View key={cle(element)} style={{ width: carte }}>
                  {rendreCarte(element, carte)}
                </View>
              ))}
            </View>
          )}
        />
      ) : null}
      {pages.length > 1 ? (
        <View style={styles.points} accessibilityLabel={`${page + 1} / ${pages.length}`}>
          {pages.map((p, index) => (
            <View key={clePage(p)} style={[styles.point, index === page ? styles.pointActif : null]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexDirection: 'row', alignItems: 'stretch' },
  points: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: SPACING.md },
  point: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.lightBorder },
  pointActif: { width: 18, backgroundColor: COULEUR_ACTIVE },
});
