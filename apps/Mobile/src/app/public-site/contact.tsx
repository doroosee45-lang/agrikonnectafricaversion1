import { Redirect } from 'expo-router';

/**
 * Ancienne entrée « Contact » du mini-site public.
 *
 * Elle affichait un formulaire factice (aucun endpoint de contact générique
 * n'existait). Le contact direct AgriKonnect Africa est désormais réel
 * (`POST /public/contact`, écran `/contact`) : la route est conservée pour les
 * anciens liens et renvoie vers le formulaire unique.
 */
export default function PublicSiteContact() {
  return <Redirect href="/contact" />;
}
