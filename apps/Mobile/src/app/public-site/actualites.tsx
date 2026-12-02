import { PageListeActualites } from '@/components/public-site/actualites/Actualites';

/** Miroir `/public-site/actualites` : même page que `/actualites`. */
export default function PublicSiteActualites() {
  return <PageListeActualites base="/public-site/actualites" accueil="/public-site" />;
}
