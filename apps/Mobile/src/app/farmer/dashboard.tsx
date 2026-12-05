import { Redirect } from 'expo-router';

/**
 * `/farmer/dashboard` (adresse d'atterrissage du rôle FARMER, parité Web) mène
 * au tableau de bord DANS le navigateur à onglets (`/farmer` = `(tabs)/index`).
 *
 * Avant, ce fichier ré-exportait l'écran du tableau de bord dans la pile, hors
 * des onglets : à la connexion, le producteur arrivait sur un tableau de bord
 * SANS barre de navigation basse (ni celle du producteur, ni celle des espaces,
 * masquée sur /farmer…). La redirection affiche la barre immédiatement.
 */
export default function FarmerDashboardRedirect() {
  return <Redirect href="/farmer" />;
}
