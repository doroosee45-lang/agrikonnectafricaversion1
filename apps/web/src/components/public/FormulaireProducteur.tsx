import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';

import { Button, Card, ErrorState, Input, Text, TextArea } from '@/components/ui';
import { LIBELLES_PRODUCTEUR as L, tx } from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { publicApi } from '@/services/endpoints';
import { COLORS } from '@/theme';
import { VERT } from '@/theme/agrikonnect';

/**
 * « Écrire au producteur » — fiche publique `/public/farms/:slug`.
 *
 * Même formulaire que le Mobile (`app/public-site/farm/[slug].tsx`) :
 * nom, e-mail et téléphone facultatifs, message de 10 caractères minimum.
 * `POST /public/farms/:slug/contact` (PUB-06) dépose le message dans les
 * notifications du producteur ; ses coordonnées ne sont jamais renvoyées.
 * Limité par IP et par ferme côté serveur (M-06).
 */
export function FormulaireProducteur({ slug }: { slug: string }) {
  const { locale } = useI18n();
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [message, setMessage] = useState('');
  const [touche, setTouche] = useState(false);
  // Pot de miel : invisible ; un robot qui le remplit est refusé par l'API.
  const [piege, setPiege] = useState('');

  const envoi = useMutation({
    mutationFn: () => publicApi.contactFarm(slug, {
      name: nom.trim() || undefined,
      email: email.trim() || undefined,
      phone: telephone.trim() || undefined,
      message: message.trim(),
      website: piege,
    }),
    onSuccess: () => {
      setMessage('');
      setTouche(false);
    },
  });

  const erreurMessage = touche && message.trim().length < 10 ? tx(L.erreurMessage, locale) : undefined;
  const erreurEmail = touche && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? tx(L.erreurEmail, locale) : undefined;

  const soumettre = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouche(true);
    if (message.trim().length < 10 || erreurEmailImmediate(email)) return;
    envoi.mutate();
  };

  return (
    <Card tone="white">
      <Text preset="h3" style={{ marginBottom: 8 }}>{tx(L.titre, locale)}</Text>
      <Text preset="caption" color={COLORS.slateGray} style={{ lineHeight: 1.6, marginBottom: 14 }}>{tx(L.confidentialite, locale)}</Text>
      <form onSubmit={soumettre} noValidate style={{ display: 'grid', gap: 12, position: 'relative' }}>
        <Input label={tx(L.champNom, locale)} optionalLabel={tx(L.facultatif, locale)} placeholder={tx(L.aideNom, locale)} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} autoComplete="name" />
        <Input label={tx(L.champEmail, locale)} optionalLabel={tx(L.facultatif, locale)} type="email" placeholder="vous@exemple.com" value={email} onChange={(e) => setEmail(e.target.value)} error={erreurEmail} autoComplete="email" />
        <Input label={tx(L.champTelephone, locale)} optionalLabel={tx(L.facultatif, locale)} type="tel" placeholder="+243 81 000 0000" value={telephone} onChange={(e) => setTelephone(e.target.value)} maxLength={30} autoComplete="tel" />
        <TextArea
          label={tx(L.champMessage, locale)}
          placeholder={tx(L.aideMessage, locale)}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onBlur={() => setTouche(true)}
          error={erreurMessage}
          maxLength={2000}
          minHeight={120}
          required
        />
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
        <Button type="submit" label={envoi.isPending ? tx(L.envoi, locale) : tx(L.envoyer, locale)} loading={envoi.isPending} disabled={envoi.isPending} fullWidth />
        {envoi.isSuccess ? (
          <div role="status" aria-live="polite" style={{ padding: 12, borderRadius: 10, backgroundColor: VERT[50], border: `1px solid ${VERT[200]}` }}>
            <Text preset="bodySm" color={COLORS.forestGreen}>✓ {tx(L.succes, locale)}</Text>
          </div>
        ) : null}
      </form>
    </Card>
  );
}

const erreurEmailImmediate = (email: string) => Boolean(email.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
