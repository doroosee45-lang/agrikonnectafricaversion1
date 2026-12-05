import { router } from 'expo-router';
import type { Ionicons } from '@expo/vector-icons';

import { INTERVALLE_SERVICES_MS } from './carrousel-horizontal';
import { CarrouselHorizontal } from './CarrouselHorizontal';
import { CartePleineLargeur } from './CartePleineLargeur';

export interface ServiceCarrousel {
  id: string;
  icone: keyof typeof Ionicons.glyphMap;
  titre: string;
  description: string;
  image: number;
}

/**
 * Carrousel HORIZONTAL classique des services (accueil mobile) : une carte
 * pleine largeur par vue (icône, titre, description), suivante toutes les 5 s.
 * Même mécanique et même carte que les Opportunités.
 *
 * Action inchangée : la carte (ou « Ouvrir ») ouvre `/services`.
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
        <CartePleineLargeur
          image={service.image}
          icone={service.icone}
          titre={service.titre}
          description={service.description}
          libelleBouton={libelleBouton}
          onPress={() => router.push('/services' as never)}
        />
      )}
    />
  );
}
