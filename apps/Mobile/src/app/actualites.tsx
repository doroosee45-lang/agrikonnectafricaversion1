import { PageListeActualites } from '@/components/public-site/actualites/Actualites';

/** Toutes les actualités publiées (parité Web `/public/blog`). */
export default function Actualites() {
  return <PageListeActualites base="/actualites" accueil="/accueil" />;
}
