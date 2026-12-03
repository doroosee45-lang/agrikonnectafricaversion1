import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, Chip, EmptyState, ErrorState, LoadingState, Section, Text, TextArea } from '@/components/ui';
import { StatusChip } from '@/components/pages';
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
import { adminApi, verificationApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { RequestError, type Verification } from '@/services/types';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme';

/**
 * ADMIN — file de vérification et décision (VER-03, levée du bloquant R1).
 *
 * - File : `GET /admin/verifications` — le tableau est `data` (l'ancien
 *   `data.items` affichait une file toujours vide).
 * - Décision : `POST /admin/operations/verification/:id/moderate` (D-R1-1),
 *   Approuver / Refuser avec motif ; jamais « suspendre ».
 * Règles partagées avec le Mobile : src/lib/decision-verification.ts.
 */
type Confirmation = { id: string; decision: DecisionVerification } | null;
type Retour = { ton: 'succes' | 'erreur'; message: string } | null;

const LIMITE = 100;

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
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={texte(TEXTES.titre, langue)} icon="🛡️">
        <div style={{ marginBottom: 24 }}>
          <Text preset="h1" style={{ marginBottom: 8 }}>{texte(TEXTES.titre, langue)}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray}>{texte(TEXTES.sousTitre, langue)}</Text>
        </div>

        <Card tone="pale" style={{ marginBottom: 24 }}>
          <Text preset="caption" color={COLORS.textPrimary} style={{ lineHeight: 1.7 }}>{texte(TEXTES.avertissement, langue)}</Text>
        </Card>

        <div role="group" aria-label={texte(TEXTES.filtre, langue)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
          {STATUTS_FILE.map((valeur) => (
            <Button
              key={valeur}
              label={texte(TEXTES[valeur], langue)}
              size="sm"
              variant={valeur === statut ? 'primary' : 'outline'}
              aria-pressed={valeur === statut}
              onClick={() => { setStatut(valeur); setConfirmation(null); setRetour(null); }}
            />
          ))}
        </div>

        {retour ? (
          <div role={retour.ton === 'erreur' ? 'alert' : 'status'} data-testid="retour-decision" style={{ marginBottom: 16 }}>
            <Text preset="bodyMd" color={retour.ton === 'erreur' ? COLORS.error : COLORS.forestGreen}>{retour.message}</Text>
          </div>
        ) : null}

        {file.isLoading ? (
          <LoadingState count={3} height={88} />
        ) : file.isError ? (
          <ErrorState error={file.error} onRetry={() => void file.refetch()} showRequestId />
        ) : demandes.length === 0 ? (
          <EmptyState title={texte(TEXTES.fileVide, langue)} icon="🛡️" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {file.data?.total !== undefined ? (
              <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.total, langue)} : ${file.data.total}`}</Text>
            ) : null}
            {demandes.map((demande) => {
              const motif = motifs[demande.id] ?? '';
              const pieces = nomsPieces(demande.documents);
              const actionsVisibles = peutDecider(demande.status, permissions);
              const enAttenteDeConfirmation = confirmation?.id === demande.id ? confirmation.decision : null;
              const probleme = enAttenteDeConfirmation ? verifierMotif(enAttenteDeConfirmation, motif) : null;
              // Saisie en cours : la règle est rappelée tant qu'une décision reste indisponible.
              const rappel = !enAttenteDeConfirmation && motif.trim() ? verifierMotif('reject', motif) : null;
              return (
                <Card key={demande.id} tone="white" data-testid="demande-verification" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Text preset="bodyMd" style={{ fontWeight: 600 }}>{`${demande.subjectType} · ${demande.subjectId}`}</Text>
                    <StatusChip value={demande.status} />
                  </div>
                  <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.niveau, langue)} : ${demande.level}`}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.organisation, langue)} : ${demande.organizationId}`}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.deposeeLe, langue)} : ${formatDate(demande.createdAt, locale)}`}</Text>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Text preset="caption" color={COLORS.slateGray}>{`${texte(TEXTES.pieces, langue)} :`}</Text>
                    {pieces.length === 0
                      ? <Text preset="caption" color={COLORS.slateGray}>{texte(TEXTES.aucunePiece, langue)}</Text>
                      : pieces.map((nom) => <Chip key={nom} label={nom} size="sm" />)}
                  </div>
                  {demande.reason ? (
                    <Text preset="caption" color={COLORS.textPrimary}>{`${texte(TEXTES.motifEnregistre, langue)} : ${demande.reason}`}</Text>
                  ) : null}

                  {actionsVisibles ? (
                    <div data-testid="actions-decision" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                      <TextArea
                        label={texte(TEXTES.motif, langue)}
                        value={motif}
                        maxLength={MOTIF_MAX}
                        minHeight={72}
                        onChange={(evenement) => {
                          const valeur = evenement.target.value;
                          setMotifs((courant) => ({ ...courant, [demande.id]: valeur }));
                        }}
                        error={probleme ? texte(MESSAGES_MOTIF[probleme], langue) : undefined}
                        hint={rappel ? texte(MESSAGES_MOTIF[rappel], langue) : undefined}
                        disabled={decider.isPending}
                      />
                      {enAttenteDeConfirmation ? (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <Text preset="bodyMd">
                            {texte(enAttenteDeConfirmation === 'approve' ? TEXTES.confirmerApprobation : TEXTES.confirmerRefus, langue)}
                          </Text>
                          <Button
                            label={texte(TEXTES.confirmer, langue)}
                            size="sm"
                            variant={enAttenteDeConfirmation === 'reject' ? 'danger' : 'primary'}
                            loading={decider.isPending}
                            disabled={decider.isPending || probleme !== null}
                            onClick={() => {
                              if (decider.isPending || verifierMotif(enAttenteDeConfirmation, motif) !== null) return;
                              setRetour(null);
                              decider.mutate({ id: demande.id, decision: enAttenteDeConfirmation });
                            }}
                          />
                          <Button label={texte(TEXTES.annuler, langue)} size="sm" variant="ghost" disabled={decider.isPending} onClick={() => setConfirmation(null)} />
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <Button
                            label={texte(TEXTES.approuver, langue)}
                            size="sm"
                            disabled={decider.isPending || verifierMotif('approve', motif) !== null}
                            onClick={() => setConfirmation({ id: demande.id, decision: 'approve' })}
                          />
                          <Button
                            label={texte(TEXTES.refuser, langue)}
                            size="sm"
                            variant="danger"
                            disabled={decider.isPending || verifierMotif('reject', motif) !== null}
                            onClick={() => setConfirmation({ id: demande.id, decision: 'reject' })}
                          />
                        </div>
                      )}
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </AuthGate>
    </Section>
  );
}
