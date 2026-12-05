import { useSyncExternalStore } from 'react';

/**
 * La barre basse publique est-elle à l'écran ?
 *
 * `RolePersistentNav` (barre de l'espace connecté : Espace, Messages, Alertes…)
 * est montée à la racine, au-dessus de toutes les pages. Sur une page publique,
 * la barre basse publique la remplace : sans ce signal, un utilisateur connecté
 * verrait deux barres superposées. La barre publique s'inscrit seulement quand
 * son écran a le FOCUS (les écrans d'une pile restent montés en arrière-plan).
 */
let compteur = 0;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());

/** Inscrit la barre publique ; renvoie la fonction de désinscription. */
export function signalerBarrePublique(): () => void {
  compteur += 1;
  prevenir();
  let actif = true;
  return () => {
    if (!actif) return;
    actif = false;
    compteur = Math.max(0, compteur - 1);
    prevenir();
  };
}

export const barrePubliqueAffichee = () => compteur > 0;

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

export function useBarrePubliqueAffichee(): boolean {
  return useSyncExternalStore(abonner, barrePubliqueAffichee, barrePubliqueAffichee);
}
