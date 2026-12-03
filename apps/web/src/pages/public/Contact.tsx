import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';

import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { IMAGES_CONTENU } from '@/components/public/imagesContenu';
import { Button, Card, ErrorState, Input, Section, Text, TextArea } from '@/components/ui';
import {
  COORDONNEES_OFFICIELLES,
  LIBELLES_CONTACT as L,
  OBJETS_CONTACT,
  tx,
  validerContact,
  type ErreursContact,
  type ValeursContact,
} from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { publicApi } from '@/services/endpoints';
import { COLORS, RADIUS } from '@/theme';
import { VERT } from '@/theme/agrikonnect';

const VIDE: ValeursContact = { fullName: '', email: '', phone: '', subject: '', message: '' };

/**
 * PUBLIC — Contact direct AgriKonnect Africa (`/public/contact`), sans compte.
 *
 * Hero officiel, puis deux colonnes : coordonnées officielles de la structure
 * (Kinshasa, e-mail, horaires, liens utiles) et formulaire. Envoi :
 * `POST /public/contact` — enregistré en base et transmis à l'équipe. Textes
 * et validation partagés avec le Mobile `/contact` (`lib/contenu-public.ts`).
 */
export default function PublicContact() {
  const { locale } = useI18n();
  const [valeurs, setValeurs] = useState<ValeursContact>(VIDE);
  const [erreurs, setErreurs] = useState<ErreursContact>({});
  // Pot de miel : champ invisible ; un robot qui le remplit est refusé par l'API.
  const [piege, setPiege] = useState('');

  const envoi = useMutation({
    mutationFn: () => publicApi.contact({
      fullName: valeurs.fullName.trim(),
      email: valeurs.email.trim(),
      phone: valeurs.phone.trim() || undefined,
      subject: valeurs.subject as Exclude<ValeursContact['subject'], ''>,
      message: valeurs.message.trim(),
      website: piege,
    }),
    onSuccess: () => {
      setValeurs(VIDE);
      setErreurs({});
    },
  });

  const changer = (champ: keyof ValeursContact) => (valeur: string) => {
    setValeurs((courant) => ({ ...courant, [champ]: valeur }));
    if (erreurs[champ]) setErreurs((courant) => ({ ...courant, [champ]: undefined }));
  };

  const soumettre = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trouvees = validerContact(valeurs);
    setErreurs(trouvees);
    if (Object.keys(trouvees).length > 0) return;
    envoi.mutate();
  };

  const erreur = (champ: keyof ValeursContact) => (erreurs[champ] ? tx(erreurs[champ]!, locale) : undefined);

  return (
    <div className="public-home">
      <HeroCarousel
        className="home-hero"
        height={420}
        intervalMs={0}
        surtitre={tx(L.surtitre, locale)}
        slides={[{
          image: IMAGES_CONTENU.cooperative,
          titre: tx(L.titre, locale),
          sousTitre: tx(L.sousTitre, locale),
          ctaHref: '/',
          ctaLabel: tx(L.retourAccueil, locale),
        }]}
      />

      <Section dense>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 28,
          alignItems: 'start',
          maxWidth: 1120,
          margin: '0 auto',
        }}>
          {/* 1. Coordonnées officielles */}
          <Card tone="forest" style={{ display: 'grid', gap: 20 }}>
            <Text preset="h3" color={COLORS.pureWhite}>{tx(L.coordonneesTitre, locale)}</Text>
            <Coordonnee icone="📍" titre={tx(L.adresse, locale)}>
              {tx(COORDONNEES_OFFICIELLES.adresse, locale)}
            </Coordonnee>
            <Coordonnee icone="✉️" titre={tx(L.email, locale)}>
              <a href={`mailto:${COORDONNEES_OFFICIELLES.email}`} style={{ color: VERT[100], fontWeight: 700 }}>
                {COORDONNEES_OFFICIELLES.email}
              </a>
            </Coordonnee>
            <Coordonnee icone="🕗" titre={tx(L.horaires, locale)}>
              {tx(COORDONNEES_OFFICIELLES.horaires, locale)}
            </Coordonnee>
            <div style={{ borderTop: '1px solid rgba(255,255,255,.18)', paddingTop: 18, display: 'grid', gap: 10 }}>
              <Text preset="overline" color={VERT[100]}>{tx(L.liensTitre, locale)}</Text>
              <LienUtile to="/auth/register">{tx(L.inscription, locale)}</LienUtile>
              <LienUtile to="/public/opportunites">{tx(L.opportunites, locale)}</LienUtile>
              <LienUtile to="/public/farmers">{tx(L.producteur, locale)}</LienUtile>
            </div>
          </Card>

          {/* 2. Formulaire sans compte */}
          <Card tone="white" style={{ display: 'grid', gap: 16 }}>
            <div>
              <Text preset="h3" style={{ marginBottom: 6 }}>{tx(L.formulaireTitre, locale)}</Text>
              <Text preset="bodySm" color={COLORS.slateGray}>{tx(L.formulaireSousTitre, locale)}</Text>
            </div>

            {envoi.isSuccess ? (
              <div role="status" aria-live="polite" style={{ display: 'grid', gap: 12, padding: 18, borderRadius: RADIUS.md, backgroundColor: VERT[50], border: `1px solid ${VERT[200]}` }}>
                <Text preset="h4" color={COLORS.forestGreen}>✓ {tx(L.succesTitre, locale)}</Text>
                <Text preset="bodyMd" color={COLORS.textPrimary}>{tx(L.succesTexte, locale)}</Text>
                <div><Button label={tx(L.nouveauMessage, locale)} variant="outline" size="sm" type="button" onClick={() => envoi.reset()} /></div>
              </div>
            ) : (
              <form onSubmit={soumettre} noValidate style={{ display: 'grid', gap: 14 }}>
                <Input
                  label={tx(L.champNom, locale)}
                  value={valeurs.fullName}
                  onChange={(e) => changer('fullName')(e.target.value)}
                  error={erreur('fullName')}
                  maxLength={160}
                  autoComplete="name"
                  required
                />
                <Input
                  label={tx(L.champEmail, locale)}
                  type="email"
                  value={valeurs.email}
                  onChange={(e) => changer('email')(e.target.value)}
                  error={erreur('email')}
                  maxLength={254}
                  autoComplete="email"
                  required
                />
                <Input
                  label={tx(L.champTelephone, locale)}
                  optionalLabel={tx(L.facultatif, locale)}
                  type="tel"
                  value={valeurs.phone}
                  onChange={(e) => changer('phone')(e.target.value)}
                  error={erreur('phone')}
                  maxLength={30}
                  autoComplete="tel"
                  placeholder="+243 …"
                />
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.textPrimary }}>{tx(L.champObjet, locale)}</span>
                  <select
                    value={valeurs.subject}
                    onChange={(e) => changer('subject')(e.target.value)}
                    required
                    aria-invalid={Boolean(erreurs.subject)}
                    style={champSelect(Boolean(erreurs.subject))}
                  >
                    <option value="">{tx(L.choisirObjet, locale)}</option>
                    {OBJETS_CONTACT.map((objet) => (
                      <option key={objet.id} value={objet.id}>{tx(objet.libelle, locale)}</option>
                    ))}
                  </select>
                  {erreurs.subject ? <span style={{ fontSize: 12, color: COLORS.error }}>{erreur('subject')}</span> : null}
                </label>
                <TextArea
                  label={tx(L.champMessage, locale)}
                  value={valeurs.message}
                  onChange={(e) => changer('message')(e.target.value)}
                  error={erreur('message')}
                  hint={tx(L.aideMessage, locale)}
                  maxLength={5000}
                  minHeight={150}
                  required
                />
                {/* Pot de miel : hors écran, ignoré des lecteurs d'écran et du clavier. */}
                <input
                  type="text"
                  name="website"
                  value={piege}
                  onChange={(e) => setPiege(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  style={{ position: 'absolute', left: -10000, width: 1, height: 1, opacity: 0 }}
                />

                {envoi.isError ? <ErrorState error={envoi.error} showRequestId /> : null}

                <Button
                  type="submit"
                  label={envoi.isPending ? tx(L.envoi, locale) : tx(L.envoyer, locale)}
                  loading={envoi.isPending}
                  disabled={envoi.isPending}
                  fullWidth
                />
                <Text preset="caption" color={COLORS.slateGray}>{tx(L.confidentialite, locale)}</Text>
              </form>
            )}
          </Card>
        </div>
      </Section>
    </div>
  );
}

const champSelect = (enErreur: boolean): CSSProperties => ({
  width: '100%',
  boxSizing: 'border-box',
  height: 44,
  padding: '0 12px',
  fontSize: 15,
  fontFamily: 'var(--font-body)',
  borderRadius: RADIUS.md,
  border: `1.5px solid ${enErreur ? COLORS.error : COLORS.lightBorder}`,
  backgroundColor: COLORS.pureWhite,
  color: COLORS.textPrimary,
});

function Coordonnee({ icone, titre, children }: { icone: string; titre: string; children: ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: 12, alignItems: 'start' }}>
      <span aria-hidden="true" style={{ fontSize: 20, lineHeight: '24px' }}>{icone}</span>
      <div style={{ display: 'grid', gap: 2 }}>
        <Text preset="overline" color={VERT[100]}>{titre}</Text>
        <Text preset="bodyMd" color={COLORS.pureWhite}>{children}</Text>
      </div>
    </div>
  );
}

function LienUtile({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} style={{ color: COLORS.pureWhite, fontWeight: 600, textDecoration: 'none' }}>
      → {children}
    </Link>
  );
}
