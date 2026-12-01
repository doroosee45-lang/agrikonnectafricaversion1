import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, Input, LoadingState, Section, Text, TextArea } from '@/components/ui';
import { farmApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS, DURATION, EASE } from '@/theme';
import { useI18n } from '@/i18n';

/** FARMER — création d'une exploitation. */
export default function FarmerFarmCreate() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const farm = useQuery({
    queryKey: queryKeys.farms.one(id ?? ''),
    queryFn: () => farmApi.get(id ?? '').then((result) => result.data),
    enabled: isAuthenticated && Boolean(id),
    retry: false,
  });
  const [name, setName] = useState('');
  const [farmType, setFarmType] = useState('FAMILIALE');
  const [countryCode, setCountryCode] = useState('CD');
  const [province, setProvince] = useState('');
  const [territory, setTerritory] = useState('');
  const [sector, setSector] = useState('');
  const [village, setVillage] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [totalAreaHa, setTotalAreaHa] = useState('');
  const [managerName, setManagerName] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState('');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!farm.data) return;
    setName(farm.data.name);
    setFarmType(farm.data.farmType);
    setCountryCode(farm.data.countryCode);
    setProvince(farm.data.province ?? '');
    setTerritory(farm.data.territory ?? '');
    setSector(farm.data.sector ?? '');
    setVillage(farm.data.village ?? '');
    setLatitude(farm.data.latitude === null ? '' : String(farm.data.latitude));
    setLongitude(farm.data.longitude === null ? '' : String(farm.data.longitude));
    setTotalAreaHa(farm.data.totalAreaHa === null ? '' : String(farm.data.totalAreaHa));
    setManagerName(farm.data.managerName ?? '');
    setDescription(farm.data.description ?? '');
    setPhotos((farm.data.photos ?? []).join(', '));
  }, [farm.data]);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        farmType,
        countryCode,
        province: province.trim(),
        territory: territory.trim(),
        sector: sector.trim() || undefined,
        village: village.trim() || undefined,
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        totalAreaHa: totalAreaHa ? Number(totalAreaHa) : undefined,
        managerName: managerName.trim() || undefined,
        description: description.trim() || undefined,
        photos: photos.split(',').map((url) => url.trim()).filter(Boolean),
      };
      return id ? farmApi.update(id, payload) : farmApi.create(payload);
    },
    onSuccess: () => {
      setError(null);
      navigate(id ? `/farmer/farms/${id}` : '/farmer/farms');
    },
    onError: (caught) => setError(caught),
  });

  const capturePosition = () => {
    if (!navigator.geolocation) {
      setError(new Error('La géolocalisation n’est pas disponible sur cet appareil.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLatitude(String(coords.latitude));
        setLongitude(String(coords.longitude));
        setError(null);
      },
      (caught) => setError(new Error(`Position GPS indisponible : ${caught.message}`)),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={t('ui.nouvelleExploitation')} icon="🏡">
        <div style={{ marginBottom: 24 }}>
          <Link to="/farmer/farms" style={{ fontSize: 13, color: COLORS.slateGray, textDecoration: 'none' }}>{t('ui.retourAuxExploitations_d3556')}</Link>
        </div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.slow / 1000, ease: EASE.out }} style={{ maxWidth: 640 }}>
          <Text preset="h1" style={{ marginBottom: 8 }}>{id ? 'Modifier l’exploitation' : t('ui.nouvelleExploitation')}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 32 }}>{t('ui.lesInformationsSaisiesIciSontMarquees')}</Text>

          {id && farm.isLoading ? <LoadingState count={2} height={100} /> : null}
          {id && farm.isError ? <ErrorState error={farm.error} onRetry={() => void farm.refetch()} showRequestId /> : null}
          {(!id || farm.data) && !farm.isError ? <Card tone="white">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                save.mutate();
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              <Input label={`${t('ui.nom')} *`} value={name} onChange={(event) => setName(event.target.value)} required />
              <label>
                <span style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600 }}>Type d’exploitation *</span>
                <select value={farmType} onChange={(event) => setFarmType(event.target.value)} required style={selectStyle}>
                  <option value="FAMILIALE">Familiale</option>
                  <option value="SEMI_INDUSTRIELLE">Semi-industrielle</option>
                  <option value="AGRO_INDUSTRIELLE">Agro-industrielle</option>
                  <option value="EXPERIMENTALE">Expérimentale</option>
                </select>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Input label={`${t('ui.codePays')} *`} value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase().slice(0, 2))} required maxLength={2} />
                <Input label={`${t('ui.province')} *`} value={province} onChange={(event) => setProvince(event.target.value)} required />
              </div>
              <Input label="Territoire ou commune *" value={territory} onChange={(event) => setTerritory(event.target.value)} required />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Input label="Secteur / Chefferie" value={sector} onChange={(event) => setSector(event.target.value)} optionalLabel={t('ui.optionnel')} />
                <Input label="Village / Localité" value={village} onChange={(event) => setVillage(event.target.value)} optionalLabel={t('ui.optionnel')} />
              </div>
              <Button label="Ma position GPS" type="button" variant="outline" onClick={capturePosition} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Input label="Latitude WGS84" type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} optionalLabel={t('ui.optionnel')} />
                <Input label="Longitude WGS84" type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} optionalLabel={t('ui.optionnel')} />
              </div>
              <Input label={t('ui.surfaceTotaleHa')} type="number" step="0.01" value={totalAreaHa} onChange={(event) => setTotalAreaHa(event.target.value)} optionalLabel={t('ui.optionnel')} />
              <Input label="Nom du responsable d’exploitation" value={managerName} onChange={(event) => setManagerName(event.target.value)} optionalLabel={t('ui.optionnel')} />
              <TextArea label={t('ui.description')} value={description} onChange={(event) => setDescription(event.target.value)} minHeight={110} optionalLabel={t('ui.optionnel')} />
              <Input label="Photos de terrain (URLs séparées par des virgules)" value={photos} onChange={(event) => setPhotos(event.target.value)} optionalLabel={t('ui.optionnel')} />

              {error ? <ErrorState error={error} showRequestId /> : null}

              <Button label={id ? 'Enregistrer les modifications' : t('ui.creerLExploitation')} type="submit" loading={save.isPending} disabled={!name.trim() || !province.trim() || !territory.trim()} />
            </form>
          </Card> : null}
        </motion.div>
      </AuthGate>
    </Section>
  );
}

const selectStyle = { width: '100%', height: 44, padding: '0 12px', border: `1px solid ${COLORS.lightBorder}`, borderRadius: 8, background: COLORS.pureWhite, color: COLORS.textPrimary } as const;
