import type { CleImage } from '@/lib/contenu-public';

/** Images Web des pages éditoriales (Filières, Opportunités) — mêmes visuels que le Mobile. */
export const IMAGES_CONTENU: Record<CleImage, string> = {
  manioc: new URL('../../assets/cultures/manioc.jpg', import.meta.url).href,
  mais: new URL('../../assets/cultures/mais.jpg', import.meta.url).href,
  riz: new URL('../../assets/cultures/riz.jpg', import.meta.url).href,
  haricot: new URL('../../assets/cultures/haricot.jpg', import.meta.url).href,
  arachide: new URL('../../assets/cultures/arachide.jpg', import.meta.url).href,
  cacao: new URL('../../assets/cultures/cacao.jpg', import.meta.url).href,
  cafe: new URL('../../assets/cultures/cafe.jpg', import.meta.url).href,
  palmier: new URL('../../assets/cultures/palmier.jpg', import.meta.url).href,
  bananier: new URL('../../assets/cultures/bananier.jpg', import.meta.url).href,
  elevage: new URL('../../assets/hero/elevage.jpg', import.meta.url).href,
  terres: new URL('../../assets/hero/terres-aeriennes.jpg', import.meta.url).href,
  recolte: new URL('../../assets/hero/recolte.jpg', import.meta.url).href,
  marche: new URL('../../assets/hero/marche.jpg', import.meta.url).href,
  cooperative: new URL('../../assets/hero/cooperative.jpg', import.meta.url).href,
  tracabilite: new URL('../../assets/hero/tracabilite-lot.jpg', import.meta.url).href,
  formation: new URL('../../assets/partenaires/formation.jpg', import.meta.url).href,
  technologie: new URL('../../assets/hero/technologie-capteurs.jpg', import.meta.url).href,
  sol: new URL('../../assets/hero/sol-analyse.jpg', import.meta.url).href,
  investissement: new URL('../../assets/hero/investissement-projet.jpg', import.meta.url).href,
  carte: new URL('../../assets/partenaires/carte-parcelle.jpg', import.meta.url).href,
  champs: new URL('../../assets/hero/champs-manioc.jpg', import.meta.url).href,
};
