import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, Input, LoadingState, Section, Text, TextArea } from '@/components/ui';
import { farmApi, plotApi, referenceApi } from '@/services/endpoints';
import { lireGeometrie } from '@/lib/validation-client';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS, DURATION, EASE } from '@/theme';
import { useI18n } from '@/i18n';

/** FARMER — création d'une parcelle. */
export default function FarmerPlotCreate() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const plot = useQuery({
    queryKey: queryKeys.plots.one(id ?? ''),
    queryFn: () => plotApi.get(id ?? '').then((result) => result.data),
    enabled: isAuthenticated && Boolean(id),
    retry: false,
  });
  const [farmId, setFarmId] = useState('');
  const [name, setName] = useState('');
  const [geometry, setGeometry] = useState('');
  const [soilType, setSoilType] = useState('');
  const [currentCropId, setCurrentCropId] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [calculatedAreaHa, setCalculatedAreaHa] = useState<number | null>(null);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const farms = useQuery({ queryKey: queryKeys.farms.list({ limit: 100 }), queryFn: () => farmApi.list({ limit: 100 }).then((result) => result.data) });
  const crops = useQuery({ queryKey: queryKeys.crops.all, queryFn: () => referenceApi.crops().then((result) => result.data) });
  useEffect(() => {
    if (!plot.data) return;
    setFarmId(plot.data.farmId);
    setName(plot.data.name);
    setGeometry(JSON.stringify(plot.data.geometry, null, 2));
    setSoilType(plot.data.soilType ?? '');
    setCurrentCropId(plot.data.currentCropId ?? '');
    setStatus(plot.data.status);
    setDescription(plot.data.description ?? '');
    setCode(plot.data.code ?? '');
    setCalculatedAreaHa(plot.data.areaHa);
  }, [plot.data]);
  const save = useMutation({
    mutationFn: async () => {
      // Audit WM-F6 — GeoJSON analysé et borné (≤ 2 000 sommets par anneau, ≤ 10 anneaux) avant envoi.
      const parsedGeometry = lireGeometrie(geometry);
      const payload = {
        farmId: farmId.trim(),
        name: name.trim(),
        geometry: parsedGeometry,
        soilType: soilType || undefined,
        currentCropId: currentCropId || undefined,
        status,
        description: description.trim() || undefined,
        ...(id && plot.data ? { version: plot.data.version } : {}),
      };
      return id ? plotApi.update(id, payload) : plotApi.create(payload);
    },
    onSuccess: (result) => {
      setError(null);
      if (id) {
        setCode(result.data.code ?? plot.data?.code ?? '');
        setCalculatedAreaHa(result.data.areaHa);
        void plot.refetch();
      }
    },
    onError: (caught) => setError(caught),
  });
  const savePlot = async () => {
    try {
      const result = await save.mutateAsync();
      if (!id) {
        const data = result.data as unknown as { plot?: { code?: string }; computed?: { calculatedAreaHa?: number | null } };
        setCode(data.plot?.code ?? '');
        setCalculatedAreaHa(data.computed?.calculatedAreaHa ?? null);
      }
      setCreated(true);
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={id ? 'Modifier la parcelle' : t('ui.nouvelleParcelle')} icon="🗺️">
        <div style={{ marginBottom: 24 }}>
          <Link to="/farmer/plots" style={{ fontSize: 13, color: COLORS.slateGray, textDecoration: 'none' }}>{t('ui.retourAuxParcelles')}</Link>
        </div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.slow / 1000, ease: EASE.out }} style={{ maxWidth: 640 }}>
          <Text preset="h1" style={{ marginBottom: 8 }}>{id ? 'Modifier la parcelle' : t('ui.nouvelleParcelle')}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 32 }}>{t('ui.laLocalisationSaisieEstApproximativeElle')}</Text>

          {id && plot.isLoading ? <LoadingState count={2} height={100} /> : null}
          {id && plot.isError ? <ErrorState error={plot.error} onRetry={() => void plot.refetch()} showRequestId /> : null}
          {(!id || plot.data) && !plot.isError ? <Card tone="white">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                save.mutate();
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              {id ? (
                <Input label="Exploitation *" value={plot.data?.farm.name ?? ''} readOnly />
              ) : (
                <label>
                  <span style={labelStyle}>Exploitation *</span>
                  <select required value={farmId} onChange={(event) => setFarmId(event.target.value)} style={selectStyle}>
                    <option value="">Sélectionner une exploitation</option>
                    {(farms.data ?? []).map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}
                  </select>
                </label>
              )}
              <Input label={`${t('ui.nom')} *`} value={name} onChange={(event) => setName(event.target.value)} required />
              <TextArea label="Géométrie GeoJSON (polygone fermé) *" value={geometry} onChange={(event) => setGeometry(event.target.value)} minHeight={140} required />
              <label>
                <span style={labelStyle}>Type de sol</span>
                <select value={soilType} onChange={(event) => setSoilType(event.target.value)} style={selectStyle}>
                  <option value="">Sélectionner</option>
                  {['ARGILEUX', 'SABLEUX', 'LIMONEUX', 'SABLO_ARGILEUX', 'EQUILIBRE'].map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label>
                <span style={labelStyle}>Culture actuelle</span>
                <select value={currentCropId} onChange={(event) => setCurrentCropId(event.target.value)} style={selectStyle}>
                  <option value="">Aucune</option>
                  {(crops.data ?? []).map((crop) => <option key={crop.id} value={crop.id}>{crop.names?.fr ?? crop.slug}</option>)}
                </select>
              </label>
              <label>
                <span style={labelStyle}>Statut</span>
                <select value={status} onChange={(event) => setStatus(event.target.value)} style={selectStyle}>
                  {['ACTIVE', 'FALLOW', 'PREPARATION', 'ARCHIVED'].map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <TextArea label="Observations de terrain" value={description} onChange={(event) => setDescription(event.target.value)} minHeight={100} optionalLabel={t('ui.optionnel')} />
              <Input label="Code de parcelle (généré par l’API)" value={code || 'Généré après enregistrement'} readOnly />
              <Input label="Superficie calculée (ha)" value={calculatedAreaHa === null ? 'Calculée après enregistrement' : String(calculatedAreaHa)} readOnly />
              {created ? <Button label="Retour aux parcelles" variant="outline" onClick={() => navigate(id ? `/farmer/plots/${id}` : '/farmer/plots')} /> : null}

              {error ? <ErrorState error={error} showRequestId /> : null}

              <Button label={id ? 'Enregistrer les modifications' : t('ui.creerLaParcelle')} type="button" onClick={() => void savePlot()} loading={save.isPending} disabled={!name.trim() || !farmId.trim() || !geometry.trim()} />
            </form>
          </Card> : null}
        </motion.div>
      </AuthGate>
    </Section>
  );
}

const labelStyle = { display: 'block', marginBottom: 6, color: COLORS.textPrimary, fontSize: 13, fontWeight: 600 } as const;
const selectStyle = { width: '100%', height: 44, padding: '0 12px', border: `1px solid ${COLORS.lightBorder}`, borderRadius: 8, background: COLORS.pureWhite, color: COLORS.textPrimary } as const;
