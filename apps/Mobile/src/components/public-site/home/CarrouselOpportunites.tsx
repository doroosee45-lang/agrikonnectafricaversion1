import { router } from 'expo-router';

import { INTERVALLE_OPPORTUNITES_MS } from './carrousel-horizontal';
import { CarrouselHorizontal } from './CarrouselHorizontal';
import { CartePleineLargeur } from './CartePleineLargeur';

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
      rendreCarte={(opportunite) => (
        <CartePleineLargeur
          image={opportunite.image}
          titre={opportunite.titre}
          description={opportunite.description}
          libelleBouton={libelleBouton}
          onPress={() => router.push(`/opportunites?profil=${opportunite.profil}` as never)}
        />
      )}
    />
  );
}
