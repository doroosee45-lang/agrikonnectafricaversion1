import { router } from 'expo-router';

import { CartePhoto } from '@/components/public-site/CartePhoto';

import { INTERVALLE_SERVICES_MS } from './carrousel-horizontal';
import { CarrouselHorizontal } from './CarrouselHorizontal';

export interface ServiceCarrousel {
  id: string;
  titre: string;
  description: string;
  image: number;
}

/**
 * Carrousel HORIZONTAL classique des services (accueil mobile) : une carte
 * pleine largeur par vue, suivante toutes les 5 s (même mécanique que les
 * Opportunités).
 *
 * Carte au style PHOTO des actualités et de la page Services (`CartePhoto`) :
 * photo pleine hauteur, dégradé vert sombre, titre et résumé blancs, bouton terre.
 * Action inchangée : « Ouvrir » ouvre `/services`.
 */
export function CarrouselServices({ services, libelleBouton }: { services: ServiceCarrousel[]; libelleBouton: string }) {
  return (
    <CarrouselHorizontal
      testID="carrousel-services"
      elements={services}
      cle={(s) => s.id}
      parPage={1}
      intervalleMs={INTERVALLE_SERVICES_MS}
      rendreCarte={(service) => (
        <CartePhoto
          image={service.image}
          alt={service.titre}
          titre={service.titre}
          resume={service.description}
          lignesResume={3}
          libelleBouton={libelleBouton}
          onPress={() => router.push('/services' as never)}
        />
      )}
    />
  );
}
