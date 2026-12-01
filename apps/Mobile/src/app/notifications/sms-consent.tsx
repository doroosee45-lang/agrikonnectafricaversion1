import { Redirect } from 'expo-router';

/**
 * Consentement SMS — hors périmètre V1.
 *
 * Le consentement ne sert qu'aux alertes agronomiques par SMS, reportées en V3
 * (Bloc 2). Le Core API V1 ne monte pas `/sms/consent` : l'écran et son client
 * d'API sont retirés. La route est conservée pour qu'un ancien lien profond
 * n'aboutisse pas sur « page introuvable » — miroir de la redirection Web.
 */
export default function SmsConsentHorsV1() {
  return <Redirect href="/notifications" />;
}
