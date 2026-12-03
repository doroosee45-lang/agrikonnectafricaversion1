import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, ErrorState, Input, Screen, Section, Text } from '@/components/ui';
import { tx } from '@/lib/contenu-public';
import { corpsImportMembres, EXEMPLE_CSV_IMPORT, MAX_LIGNES_IMPORT, verifierCsvImport, type ProblemeCsv } from '@/lib/importMembres';
import { cooperativeApi } from '@/services/api/endpoints';
import type { ImportMembresResultat } from '@/services/api/types';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

/**
 * ORGANISATION — import de membres en masse (CSV), parité Web
 * (apps/web/src/pages/organization/MemberImport.tsx).
 *
 * Audit M-H1 — contrat serveur EXACT : `{ csv, dryRun }` → `{ summary, results }`.
 * Deux temps, comme sur le Web :
 * 1. `dryRun: true` — le fichier est analysé, rien n'est écrit ;
 * 2. `dryRun: false` — chaque ligne retenue émet une invitation (statut INVITED).
 * Importer une liste ne vaut pas consentement : chaque personne accepte elle-même.
 */
const T = {
  format: {
    fr: `Format CSV : séparateur virgule ou point-virgule. La colonne « email » ou « phone » est obligatoire ; « consentscopes » est facultative (portées séparées par | parmi profile, plots, productions, soil). ${MAX_LIGNES_IMPORT} lignes au plus.`,
    en: `CSV format: comma or semicolon separator. The "email" or "phone" column is required; "consentscopes" is optional (scopes separated by | among profile, plots, productions, soil). At most ${MAX_LIGNES_IMPORT} rows.`,
  },
  exemple: { fr: 'Exemple', en: 'Example' },
  contenu: { fr: 'Contenu CSV', en: 'CSV content' },
  analyser: { fr: 'Analyser sans écrire', en: 'Analyse without writing' },
  emettre: { fr: 'Émettre les invitations', en: 'Send the invitations' },
  analyse: { fr: 'Analyse : rien n’a été écrit.', en: 'Analysis: nothing was written.' },
  emis: { fr: 'Invitations émises.', en: 'Invitations sent.' },
  lignes: { fr: 'Lignes', en: 'Rows' },
  retenues: { fr: 'Retenues', en: 'Accepted' },
  doublons: { fr: 'Doublons', en: 'Duplicates' },
  erreurs: { fr: 'Erreurs', en: 'Errors' },
  ligne: { fr: 'Ligne', en: 'Row' },
  aucuneCoop: { fr: 'Aucune coopérative rattachée à votre organisation.', en: 'No cooperative is linked to your organization.' },
} as const;

const PROBLEMES: Record<ProblemeCsv, { fr: string; en: string }> = {
  vide: { fr: 'Collez le contenu du fichier CSV.', en: 'Paste the CSV file content.' },
  entete: { fr: 'La première ligne doit contenir une colonne « email » ou « phone ».', en: 'The first row must contain an "email" or "phone" column.' },
  aucuneLigne: { fr: 'Le fichier doit contenir au moins une ligne après l’en-tête.', en: 'The file must contain at least one row after the header.' },
  tropDeLignes: { fr: `Import limité à ${MAX_LIGNES_IMPORT} lignes par fichier.`, en: `Import limited to ${MAX_LIGNES_IMPORT} rows per file.` },
  tropLong: { fr: 'Fichier trop volumineux (100 000 caractères au plus).', en: 'File too large (100,000 characters at most).' },
};

export default function OrganizationMemberImport() {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const [csv, setCsv] = useState('');
  const [rapport, setRapport] = useState<ImportMembresResultat | null>(null);

  const current = useQuery({
    queryKey: queryKeys.cooperatives.current,
    queryFn: () => cooperativeApi.current().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const cooperativeId = current.data?.id ?? null;
  const probleme = csv.trim().length > 0 ? verifierCsvImport(csv) : null;

  const importer = useMutation({
    mutationFn: (dryRun: boolean) =>
      cooperativeApi.importMembers(cooperativeId ?? '', corpsImportMembres(csv, dryRun)).then((r) => r.data),
    onSuccess: (resultat) => {
      setRapport(resultat);
      if (!resultat.summary.dryRun && cooperativeId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.cooperatives.members(cooperativeId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.cooperatives.overview(cooperativeId) });
      }
    },
    onError: () => setRapport(null),
  });

  const resume = rapport?.summary;
  const bloque = !cooperativeId || csv.trim().length === 0 || probleme !== null;

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={t('ui.importDeMembres')} subtitle={t('ui.ajoutezPlusieursMembresALaFois')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.importDeMembres')} icon="cloud-upload-outline">
          <Card tone="pale">
            <Text preset="caption" color={COLORS.slateGray}>{tx(T.format, locale)}</Text>
            <Text preset="caption" color={COLORS.textPrimary} style={styles.exemple}>{`${tx(T.exemple, locale)} :\n${EXEMPLE_CSV_IMPORT}`}</Text>
          </Card>
          <Card tone="white">
            <View style={styles.form}>
              <Input
                label={tx(T.contenu, locale)}
                value={csv}
                onChangeText={(valeur) => { setCsv(valeur); setRapport(null); }}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                helper={probleme ? tx(PROBLEMES[probleme], locale) : undefined}
              />
              {importer.isError ? <ErrorState error={importer.error} /> : null}
              {resume ? (
                <Card tone="pale">
                  <Text preset="bodySm" style={styles.gras}>{tx(resume.dryRun ? T.analyse : T.emis, locale)}</Text>
                  <Text preset="bodySm">
                    {`${tx(T.lignes, locale)} : ${resume.totalLines} · ${tx(T.retenues, locale)} : ${resume.accepted} · ${tx(T.doublons, locale)} : ${resume.duplicates} · ${tx(T.erreurs, locale)} : ${resume.errors}`}
                  </Text>
                  {rapport.results.map((ligne) => (
                    <Text key={`${ligne.line}-${ligne.status}`} preset="caption" color={COLORS.slateGray}>
                      {`${tx(T.ligne, locale)} ${ligne.line} — ${ligne.reason ?? ligne.status}`}
                    </Text>
                  ))}
                </Card>
              ) : null}
              <Button label={tx(T.analyser, locale)} variant="outline" onPress={() => importer.mutate(true)} loading={importer.isPending && importer.variables === true} disabled={bloque} />
              <Button
                label={tx(T.emettre, locale)}
                onPress={() => importer.mutate(false)}
                loading={importer.isPending && importer.variables === false}
                // Comme sur le Web : l'émission suit une analyse réussie sans erreur bloquante.
                disabled={bloque || !resume?.dryRun || resume.accepted === 0}
              />
              {!cooperativeId && !current.isLoading ? <Text preset="caption" color={COLORS.slateGray}>{tx(T.aucuneCoop, locale)}</Text> : null}
            </View>
          </Card>
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  form: { gap: SPACING.md },
  exemple: { marginTop: SPACING.sm, fontFamily: 'monospace' },
  gras: { fontWeight: '600' },
});
