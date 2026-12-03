import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, Chip, EmptyState, ErrorState, LoadingState, Reveal, Screen, Section, Text, TextArea } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatDate } from '@/lib/format';
import {
  CLES_A_INVALIDER,
  corpsDecision,
  doitRafraichirFile,
  ENTITE_VERIFICATION,
  langueDe,
  lireFileVerifications,
  MESSAGES_MOTIF,
  messageErreurDecision,
  MOTIF_MAX,
  nomsPieces,
  notificationAdressee,
  peutDecider,
  STATUTS_FILE,
  TEXTES,
  texte,
  verifierMotif,
  type DecisionVerification,
  type StatutFile,
} from '@/lib/decision-verification';
import { adminApi, verificationApi } from '@/services/api/endpoints';
import { RequestError, type Verification } from '@/services/api/types';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

/**
 * ADMIN — file de vérification et décision « rapide » (VER-03, levée du
 * bloquant R1 ; matrice officielle : « ADMIN — vérifications et alertes
 * rapides sur Mobile », medoc/GUIDE_RECETTE_V1.md).
 *
 * Mêmes règles, mêmes textes et même contrat que le Web
 * (src/lib/decision-verification.ts, byte-identique) :
 * `POST /admin/operations/verification/:id/moderate`, Approuver / Refuser
 * avec motif, jamais « suspendre ». Décision EN LIGNE uniquement : appel
 * direct au client HTTP, sans mise en file hors ligne (ecrituresHorsLigne).
 */
type Confirmation = { id: string; decision: DecisionVerification } | null;
type Retour = { ton: 'succes' | 'erreur'; message: string } | null;

const LIMITE = 100;
const TON_STATUT = (statut: string) => (statut === 'APPROVED' ? 'success' : statut === 'REJECTED' ? 'error' : 'warning');

export default function AdminVerifications() {
  const { locale } = useI18n();
  const langue = langueDe(locale);
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const permissions = useAuthStore((state) => state.permissions);

  const [statut, setStatut] = useState<StatutFile>('PENDING');
  const [motifs, setMotifs] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [retour, setRetour] = useState<Retour>(null);

  const parametres = { status: statut, limit: LIMITE };
  const file = useQuery({
    queryKey: queryKeys.verifications.queue(parametres),
    queryFn: () =>
      verificationApi.adminQueue(parametres).then((resultat) => ({
        demandes: lireFileVerifications<Verification>(resultat.data),
        total: resultat.meta?.total,
      })),
    enabled: isAuthenticated,
    retry: false,
  });

  const invaliderFileEtCompteurs = () =>
    Promise.all(CLES_A_INVALIDER.map((cle) => queryClient.invalidateQueries({ queryKey: [...cle] })));

  const decider = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: DecisionVerification }) =>
      adminApi.moderateOperation(ENTITE_VERIFICATION, id, corpsDecision(decision, motifs[id] ?? '')).then((r) => r.data),
    onSuccess: (resultat, { id }) => {
      setConfirmation(null);
      setMotifs((courant) => ({ ...courant, [id]: '' }));
      setRetour({
        ton: 'succes',
        message: texte(notificationAdressee(resultat) ? TEXTES.enregistreeNotifiee : TEXTES.enregistreeSansDestinataire, langue),
      });
      void invaliderFileEtCompteurs();
    },
    onError: (erreur) => {
      setConfirmation(null);
      const statutHttp = erreur instanceof RequestError ? erreur.status : -1;
      setRetour({ ton: 'erreur', message: messageErreurDecision(statutHttp, erreur instanceof Error ? erreur.message : null, langue) });
      if (doitRafraichirFile(statutHttp)) void invaliderFileEtCompteurs();
    },
  });

  const demandes = file.data?.demandes ?? [];

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={texte(TEXTES.titre, langue)} subtitle={texte(TEXTES.sousTitre, langue)} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={texte(TEXTES.titre, langue)} icon="checkmark-circle-outline">
          <Card tone="pale">
            <Text preset="caption" color={COLORS.textPrimary}>{texte(TEXTES.avertissement, langue)}</Text>
            <Text preset="caption" color={COLORS.slateGray}>{texte(TEXTES.enLigneSeulement, langue)}</Text>
          </Card>

          <View style={styles.filtres} accessibilityLabel={texte(TEXTES.filtre, langue)}>
            {STATUTS_FILE.map((valeur) => (
              <Button
                key={valeur}
                label={texte(TEXTES[valeur], langue)}
                size="sm"
                variant={valeur === statut ? 'primary' : 'outline'}
                onPress={() => { setStatut(valeur); setConfirmation(null); setRetour(null); }}
                testID={`filtre-${valeur}`}
              />
            ))}
          </View>

          {retour ? (
            <Text preset="bodySm" color={retour.ton === 'erreur' ? COLORS.error : COLORS.forestGreen} accessibilityLiveRegion="polite" testID="retour-decision">
              {retour.message}
            </Text>
          ) : null}

          {file.isLoading ? (
            <LoadingState count={3} height={90} />
          ) : file.isError ? (
            <ErrorState error={file.error} onRetry={() => void file.refetch()} />
          ) : demandes.length === 0 ? (
            <EmptyState title={texte(TEXTES.fileVide, langue)} icon="checkmark-circle-outline" />
          ) : (
            <View style={styles.list}>
              {file.data?.total !== undefined ? (
                <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.total, langue)} : ${file.data.total}`}</Text>
              ) : null}
              {demandes.map((demande, index) => {
                const motif = motifs[demande.id] ?? '';
                const pieces = nomsPieces(demande.documents);
                const actionsVisibles = peutDecider(demande.status, permissions);
                const enAttenteDeConfirmation = confirmation?.id === demande.id ? confirmation.decision : null;
                const probleme = enAttenteDeConfirmation ? verifierMotif(enAttenteDeConfirmation, motif) : null;
                // Saisie en cours : la règle est rappelée tant qu'une décision reste indisponible.
                const rappel = !enAttenteDeConfirmation && motif.trim() ? verifierMotif('reject', motif) : null;
                return (
                  <Reveal key={demande.id} index={index} variant="up">
                    <Card tone="white" style={styles.carte} testID="demande-verification">
                      <View style={styles.entete}>
                        <Text preset="bodyMedium" style={styles.titre}>{`${demande.subjectType} · ${demande.subjectId}`}</Text>
                        <Chip label={demande.status} tone={TON_STATUT(demande.status)} size="sm" />
                      </View>
                      <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.niveau, langue)} : ${demande.level}`}</Text>
                      <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.organisation, langue)} : ${demande.organizationId}`}</Text>
                      <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.deposeeLe, langue)} : ${formatDate(demande.createdAt, locale)}`}</Text>
                      <Text preset="caption" color={COLORS.slateGray}>
                        {`${texte(TEXTES.pieces, langue)} : ${pieces.length === 0 ? texte(TEXTES.aucunePiece, langue) : pieces.join(', ')}`}
                      </Text>
                      {demande.reason ? (
                        <Text preset="caption" color={COLORS.textPrimary}>{`${texte(TEXTES.motifEnregistre, langue)} : ${demande.reason}`}</Text>
                      ) : null}

                      {actionsVisibles ? (
                        <View style={styles.actions} testID="actions-decision">
                          <TextArea
                            label={texte(TEXTES.motif, langue)}
                            value={motif}
                            maxLength={MOTIF_MAX}
                            minHeight={72}
                            onChangeText={(valeur) => setMotifs((courant) => ({ ...courant, [demande.id]: valeur }))}
                            error={probleme ? texte(MESSAGES_MOTIF[probleme], langue) : null}
                            helper={rappel ? texte(MESSAGES_MOTIF[rappel], langue) : undefined}
                            editable={!decider.isPending}
                          />
                          {enAttenteDeConfirmation ? (
                            <View style={styles.boutons}>
                              <Text preset="bodySm">
                                {texte(enAttenteDeConfirmation === 'approve' ? TEXTES.confirmerApprobation : TEXTES.confirmerRefus, langue)}
                              </Text>
                              <Button
                                label={texte(TEXTES.confirmer, langue)}
                                size="sm"
                                variant={enAttenteDeConfirmation === 'reject' ? 'danger' : 'primary'}
                                loading={decider.isPending}
                                disabled={decider.isPending || probleme !== null}
                                onPress={() => {
                                  if (decider.isPending || verifierMotif(enAttenteDeConfirmation, motif) !== null) return;
                                  setRetour(null);
                                  decider.mutate({ id: demande.id, decision: enAttenteDeConfirmation });
                                }}
                              />
                              <Button label={texte(TEXTES.annuler, langue)} size="sm" variant="ghost" disabled={decider.isPending} onPress={() => setConfirmation(null)} />
                            </View>
                          ) : (
                            <View style={styles.boutons}>
                              <Button
                                label={texte(TEXTES.approuver, langue)}
                                size="sm"
                                disabled={decider.isPending || verifierMotif('approve', motif) !== null}
                                onPress={() => setConfirmation({ id: demande.id, decision: 'approve' })}
                              />
                              <Button
                                label={texte(TEXTES.refuser, langue)}
                                size="sm"
                                variant="danger"
                                disabled={decider.isPending || verifierMotif('reject', motif) !== null}
                                onPress={() => setConfirmation({ id: demande.id, decision: 'reject' })}
                              />
                            </View>
                          )}
                        </View>
                      ) : null}
                    </Card>
                  </Reveal>
                );
              })}
            </View>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  list: { gap: SPACING.sm },
  carte: { gap: SPACING.xs },
  entete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
  titre: { flex: 1 },
  actions: { gap: SPACING.sm, marginTop: SPACING.sm },
  boutons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.sm },
});
