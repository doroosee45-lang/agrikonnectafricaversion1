import { useLocalSearchParams } from 'expo-router';

import { PageLectureActualite } from '@/components/public-site/actualites/Actualites';

/** Lecture d'une actualité ; le paramètre est le slug de l'article (parité Web `/public/blog/:slug`). */
export default function ActualiteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PageLectureActualite slug={String(id ?? '')} base="/actualites" />;
}
