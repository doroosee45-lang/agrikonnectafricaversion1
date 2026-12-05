import { useCallback } from 'react';
import { router, useFocusEffect, usePathname } from 'expo-router';

import { BarreOngletsBasse } from '@/components/navigation/BarreOngletsBasse';
import { useI18n } from '@/i18n';

import { signalerBarrePublique } from './barrePubliqueActive';
import { ONGLETS_PUBLICS, ongletActif } from './navigationBasse';

/**
 * Barre de navigation BASSE des écrans publics (montée par PublicShell, sous la
 * zone défilante : elle reste fixe et ne masque jamais le contenu). La barre du
 * haut (Navbar) est conservée.
 *
 * Cinq accès directs : Accueil, Exploitations, Actualités, Tracer un lot,
 * Contact. Rendu commun à toutes les barres basses (`BarreOngletsBasse`) :
 * onglet actif vert forêt avec indicateur or, marge SafeArea sous les onglets.
 */
export function BottomNavigation() {
  const { locale } = useI18n();
  const chemin = usePathname();
  const actif = ongletActif(chemin);

  // Tant que cet écran a le focus, la barre de l'espace connecté s'efface (pas de double barre).
  useFocusEffect(useCallback(() => signalerBarrePublique(), []));

  return (
    <BarreOngletsBasse
      testID="navigation-basse-publique"
      onglets={ONGLETS_PUBLICS.map((onglet) => ({
        cle: onglet.cle,
        libelle: locale === 'en' ? onglet.libelle.en : onglet.libelle.fr,
        icone: onglet.icone,
        iconeActive: onglet.iconeActive,
        actif: onglet.cle === actif,
        onPress: () => {
          if (onglet.cle !== actif || chemin !== onglet.route) router.navigate(onglet.route as never);
        },
      }))}
    />
  );
}
