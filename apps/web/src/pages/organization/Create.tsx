import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, Input, Section, Text, TextArea } from '@/components/ui';
import { organizationApi, referenceApi } from '@/services/endpoints';
import { urlHttps, urlsHttps } from '@/lib/validation-client';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme';

export default function OrganizationCreate() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const [name, setName] = useState('');
  const [type, setType] = useState<'COOPERATIVE' | 'AGRICULTURAL_COMPANY'>('COOPERATIVE');
  const [countryCode, setCountryCode] = useState('CD');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [currency, setCurrency] = useState('CDF');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [documents, setDocuments] = useState('');
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => referenceApi.countries().then((result) => result.data) });
  const create = useMutation({
    mutationFn: () => organizationApi.create({
      name: name.trim(), type, countryCode, province: province.trim(), city: city.trim(),
      currency: currency.trim().toUpperCase(),
      ...(address.trim() ? { address: address.trim() } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(logoUrl.trim() ? { logoUrl: urlHttps('URL du logo', logoUrl) } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      documents: urlsHttps('Documents', documents.split(',')),
    }),
    onSuccess: () => navigate('/organization'),
  });

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title="Créer une organisation" icon="🏢">
        <div style={{ maxWidth: 720 }}>
          <Link to="/organization" style={{ color: COLORS.slateGray, textDecoration: 'none' }}>Retour à l’organisation</Link>
          <Text preset="h1" style={{ margin: '16px 0 24px' }}>Créer une organisation</Text>
          <Card tone="white">
            <form onSubmit={(event) => { event.preventDefault(); create.mutate(); }} style={formStyle}>
              <Input label="Nom officiel *" value={name} onChange={(event) => setName(event.target.value)} required />
              <label style={labelStyle}>
                Type *
                <select value={type} onChange={(event) => setType(event.target.value as typeof type)} style={selectStyle}>
                  <option value="COOPERATIVE">Coopérative</option>
                  <option value="AGRICULTURAL_COMPANY">Entreprise agricole</option>
                </select>
              </label>
              <label style={labelStyle}>
                Pays *
                <select value={countryCode} onChange={(event) => {
                  const country = countries.data?.find((item) => item.code === event.target.value);
                  setCountryCode(event.target.value);
                  if (country) setCurrency(country.defaultCurrency);
                }} required style={selectStyle}>
                  {(countries.data ?? []).map((country) => <option key={country.code} value={country.code}>{country.name} ({country.code})</option>)}
                </select>
              </label>
              <Input label="Province *" value={province} onChange={(event) => setProvince(event.target.value)} required />
              <Input label="Ville / Territoire *" value={city} onChange={(event) => setCity(event.target.value)} required />
              <Input label="Devise ISO 4217 *" value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase().slice(0, 3))} maxLength={3} required />
              <Input label="Adresse complète" value={address} onChange={(event) => setAddress(event.target.value)} optionalLabel="Optionnel" />
              <Input label="Téléphone officiel" value={phone} onChange={(event) => setPhone(event.target.value)} optionalLabel="Optionnel" />
              <Input label="E-mail de contact" type="email" value={email} onChange={(event) => setEmail(event.target.value)} optionalLabel="Optionnel" />
              <Input label="URL du logo" type="url" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} optionalLabel="Optionnel" />
              <TextArea label="Description" value={description} onChange={(event) => setDescription(event.target.value)} minHeight={100} optionalLabel="Optionnel" />
              <Input label="Documents justificatifs (URLs séparées par des virgules)" value={documents} onChange={(event) => setDocuments(event.target.value)} optionalLabel="Optionnel" />
              {countries.isError ? <ErrorState error={countries.error} onRetry={() => void countries.refetch()} /> : null}
              {create.error ? <ErrorState error={create.error} showRequestId /> : null}
              <Button label="Créer l’organisation" type="submit" loading={create.isPending} disabled={!name.trim() || !province.trim() || !city.trim() || !/^[A-Z]{3}$/.test(currency)} />
            </form>
          </Card>
        </div>
      </AuthGate>
    </Section>
  );
}

const formStyle = { display: 'grid', gap: 16 } as const;
const labelStyle = { display: 'grid', gap: 6, color: COLORS.textPrimary, fontSize: 13, fontWeight: 600 } as const;
const selectStyle = { width: '100%', height: 44, padding: '0 12px', border: `1px solid ${COLORS.lightBorder}`, borderRadius: 8, background: COLORS.pureWhite, color: COLORS.textPrimary } as const;
