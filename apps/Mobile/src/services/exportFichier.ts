import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

/**
 * Audit WM-M3 — remise d'un export (CSV) déjà TÉLÉCHARGÉ avec la session.
 *
 * Ouvrir l'URL de l'API dans le navigateur du téléphone (`Linking.openURL`)
 * n'envoie pas l'en-tête Authorization : le serveur répondait toujours 401.
 * Ici le contenu arrive par le client HTTP authentifié, puis :
 * - natif : fichier temporaire dans le cache de l'application, puis feuille
 *   de partage du système (enregistrer, envoyer par e-mail, Drive…) ;
 * - web (Expo web) : téléchargement par une URL `blob:` révoquée aussitôt.
 */
export async function remettreFichierCsv(nomFichier: string, contenu: string): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nomFichier;
    lien.click();
    URL.revokeObjectURL(url);
    return;
  }

  if (!FileSystem.cacheDirectory) throw new Error('Stockage temporaire indisponible sur cet appareil.');
  const uri = `${FileSystem.cacheDirectory}${nomFichier}`;
  await FileSystem.writeAsStringAsync(uri, contenu, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Le partage de fichiers est indisponible sur cet appareil.');
  await Sharing.shareAsync(uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: nomFichier });
}
