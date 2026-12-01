import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Polygon, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Sprout, CloudRain, Thermometer, Sun, MapPin,
  Layers, Search, Info, Loader2, Navigation,
} from 'lucide-react';

// Correction de l'icône par défaut de Leaflet avec React
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

interface Parcelle {
  id: string;
  nom: string;
  pays: string;
  culture: string;
  superficieHa: number;
  ndvi: number;
  center: [number, number];
  polygon: [number, number][];
}

interface NasaData {
  tempMax: number | null;
  rain: number | null;
  solar: number | null;
  date: string;
}

const PARCELLES_AFRIQUE: Parcelle[] = [
  {
    id: 'P-001',
    nom: 'Ferme Kivu Agro',
    pays: 'RD Congo',
    culture: 'Café Arabica',
    superficieHa: 45.2,
    ndvi: 0.78,
    center: [-1.6777, 29.2285],
    polygon: [
      [-1.672, 29.220],
      [-1.672, 29.235],
      [-1.683, 29.235],
      [-1.683, 29.220],
    ],
  },
  {
    id: 'P-002',
    nom: 'Domaine Vallée du Fleuve',
    pays: 'Sénégal',
    culture: 'Riz Irrigué',
    superficieHa: 120.5,
    ndvi: 0.65,
    center: [16.4675, -15.6942],
    polygon: [
      [16.475, -15.705],
      [16.475, -15.685],
      [16.460, -15.685],
      [16.460, -15.705],
    ],
  },
  {
    id: 'P-003',
    nom: 'Oliveraie Cap Bon',
    pays: 'Tunisie',
    culture: 'Oliviers',
    superficieHa: 82.0,
    ndvi: 0.54,
    center: [36.4561, 10.7376],
    polygon: [
      [36.462, 10.730],
      [36.462, 10.745],
      [36.450, 10.745],
      [36.450, 10.730],
    ],
  },
  {
    id: 'P-004',
    nom: 'Coopérative Yamoussoukro',
    pays: 'Côte d’Ivoire',
    culture: 'Cacao',
    superficieHa: 64.8,
    ndvi: 0.82,
    center: [6.8276, -5.2893],
    polygon: [
      [6.835, -5.298],
      [6.835, -5.280],
      [6.820, -5.280],
      [6.820, -5.298],
    ],
  },
];

const AFRICA_CENTER: [number, number] = [2.5, 21.0];
const AFRICA_ZOOM = 3;

function ndviColor(ndvi: number): string {
  if (ndvi >= 0.7) return '#059669';
  if (ndvi >= 0.55) return '#65a30d';
  return '#d97706';
}

function toNasaDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

// NASA POWER renvoie -999 quand la donnée est manquante
function cleanValue(v: number | undefined): number | null {
  return typeof v === 'number' && v !== -999 ? Math.round(v * 10) / 10 : null;
}

// Recentre la carte et recalcule sa taille quand la mise en page change
function MapController({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(center, zoom, { duration: 1.5 });
  }, [center, zoom, map]);

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

export default function AgriKonnectMapPage({ embedded = false }: { embedded?: boolean }) {
  const [selectedParcelle, setSelectedParcelle] = useState<Parcelle | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>(AFRICA_CENTER);
  const [mapZoom, setMapZoom] = useState<number>(AFRICA_ZOOM);
  const [mapLayer, setMapLayer] = useState<'street' | 'satellite'>('satellite');
  const [searchTerm, setSearchTerm] = useState('');

  const [nasaData, setNasaData] = useState<NasaData | null>(null);
  const [loadingNasa, setLoadingNasa] = useState(false);

  const term = searchTerm.toLowerCase();
  const filteredParcelles = PARCELLES_AFRIQUE.filter(
    (p) =>
      p.nom.toLowerCase().includes(term) ||
      p.pays.toLowerCase().includes(term) ||
      p.culture.toLowerCase().includes(term)
  );

  const fetchNasaPowerData = async (lat: number, lon: number) => {
    setLoadingNasa(true);
    setNasaData(null);
    try {
      // Les données NASA POWER ont quelques jours de retard : on prend J-7
      const target = new Date();
      target.setDate(target.getDate() - 7);
      const dateStr = toNasaDate(target);

      const url =
        'https://power.larc.nasa.gov/api/temporal/daily/point' +
        '?parameters=T2M_MAX,PRECTOTCORR,ALLSKY_SFC_SW_DWN' +
        `&community=AG&longitude=${lon}&latitude=${lat}` +
        `&start=${dateStr}&end=${dateStr}&format=JSON`;

      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();

      const params = data.properties.parameter;
      const dateKey = Object.keys(params.T2M_MAX)[0];

      setNasaData({
        tempMax: cleanValue(params.T2M_MAX[dateKey]),
        rain: cleanValue(params.PRECTOTCORR[dateKey]),
        solar: cleanValue(params.ALLSKY_SFC_SW_DWN[dateKey]),
        date: `${dateKey.slice(6, 8)}/${dateKey.slice(4, 6)}/${dateKey.slice(0, 4)}`,
      });
    } catch (error) {
      console.error('Erreur NASA POWER:', error);
      setNasaData(null);
    } finally {
      setLoadingNasa(false);
    }
  };

  const handleSelectParcelle = (parcelle: Parcelle) => {
    setSelectedParcelle(parcelle);
    setMapCenter(parcelle.center);
    setMapZoom(13);
    fetchNasaPowerData(parcelle.center[0], parcelle.center[1]);
  };

  const resetAfricaView = () => {
    setSelectedParcelle(null);
    setNasaData(null);
    setMapCenter(AFRICA_CENTER);
    setMapZoom(AFRICA_ZOOM);
  };

  const fmt = (v: number | null) => (v === null ? '—' : v);

  return (
    <div
      className={`flex flex-col ${
        embedded ? 'h-full' : 'h-[100dvh]'
      } bg-slate-50 text-slate-800 font-sans`}
    >
      {/* Barre de navigation supérieure (masquée en mode intégré) */}
      {!embedded && (
        <header className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-6 sm:py-3 bg-emerald-900 text-white shadow-md z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2 bg-emerald-500 rounded-lg shrink-0">
              <Sprout className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold tracking-tight truncate">
                AgriKonnect Africa
              </h1>
              <p className="hidden sm:block text-xs text-emerald-200 truncate">
                Système d'Information Géographique & Suivi Satellite
              </p>
            </div>
          </div>

          <button
            onClick={resetAfricaView}
            aria-label="Vue continentale"
            className="flex items-center gap-2 px-2.5 py-2 sm:px-3 sm:py-1.5 text-sm bg-emerald-800 hover:bg-emerald-700 rounded-md transition shrink-0"
          >
            <Navigation className="w-4 h-4" />
            <span className="hidden sm:inline">Vue Continentale</span>
          </button>
        </header>
      )}

      {/* Mobile : carte en haut, liste dessous. Desktop : liste à gauche, carte à droite */}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
        {/* Zone de la carte interactive */}
        <main className="relative order-1 md:order-2 h-[45%] md:h-auto md:flex-1 shrink-0 md:shrink min-h-[220px]">
          {/* Sélecteur de fond de carte */}
          <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-[1000] flex items-center gap-0.5 sm:gap-1 p-1 bg-white rounded-lg shadow-md border border-slate-200">
            <Layers className="hidden sm:block w-4 h-4 text-slate-400 ml-2" />
            <button
              onClick={() => setMapLayer('satellite')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition ${
                mapLayer === 'satellite'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Satellite
            </button>
            <button
              onClick={() => setMapLayer('street')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition ${
                mapLayer === 'street'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Carte
            </button>
          </div>

          {/* Bouton « vue continentale » sur la carte (utile en mode intégré / mobile) */}
          {embedded && (
            <button
              onClick={resetAfricaView}
              aria-label="Vue continentale"
              className="absolute bottom-6 left-2.5 sm:left-4 z-[1000] flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-white text-slate-700 rounded-lg shadow-md border border-slate-200 hover:bg-slate-50 transition"
            >
              <Navigation className="w-4 h-4" />
              <span className="hidden sm:inline">Vue continentale</span>
            </button>
          )}

          <MapContainer
            center={AFRICA_CENTER}
            zoom={AFRICA_ZOOM}
            className="w-full h-full"
            // En mode intégré : évite de bloquer le défilement de la page au doigt / à la molette
            scrollWheelZoom={!embedded}
            dragging={!(embedded && L.Browser.mobile)}
          >
            <MapController center={mapCenter} zoom={mapZoom} />

            {mapLayer === 'satellite' ? (
              <TileLayer
                key="satellite"
                attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              />
            ) : (
              <TileLayer
                key="street"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
            )}

            {PARCELLES_AFRIQUE.map((parcelle) => (
              <React.Fragment key={parcelle.id}>
                <Polygon
                  positions={parcelle.polygon}
                  pathOptions={{
                    color: ndviColor(parcelle.ndvi),
                    fillColor: ndviColor(parcelle.ndvi),
                    fillOpacity: 0.35,
                    weight: selectedParcelle?.id === parcelle.id ? 3 : 2,
                  }}
                  eventHandlers={{ click: () => handleSelectParcelle(parcelle) }}
                />
                <Marker
                  position={parcelle.center}
                  eventHandlers={{ click: () => handleSelectParcelle(parcelle) }}
                >
                  <Popup>
                    <div className="text-sm">
                      <strong>{parcelle.nom}</strong>
                      <div className="flex items-center gap-1 text-slate-600 mt-1">
                        <MapPin className="w-3 h-3" />
                        {parcelle.pays}
                      </div>
                      <div className="mt-1">
                        {parcelle.culture} · {parcelle.superficieHa} ha
                      </div>
                      <div className="text-emerald-700 font-medium">NDVI : {parcelle.ndvi}</div>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            ))}
          </MapContainer>
        </main>

        {/* Panneau latéral (desktop) / panneau inférieur (mobile) */}
        <aside className="order-2 md:order-1 flex flex-1 min-h-0 flex-col w-full md:w-96 md:flex-none bg-white border-t md:border-t-0 md:border-r border-slate-200 z-10 md:shadow-lg">
          {/* Recherche */}
          <div className="p-3 sm:p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher un pays, une culture..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                // text-base sur mobile : évite le zoom automatique d'iOS au focus
                className="w-full pl-9 pr-4 py-2 text-base md:text-sm bg-slate-100 border border-transparent rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none transition"
              />
            </div>
          </div>

          {/* Liste des parcelles */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2.5 sm:space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Parcelles suivies ({filteredParcelles.length})
            </h2>

            {filteredParcelles.length === 0 && (
              <p className="text-sm text-slate-400 py-6 text-center">Aucune parcelle trouvée.</p>
            )}

            {filteredParcelles.map((parcelle) => {
              const isSelected = selectedParcelle?.id === parcelle.id;
              return (
                <button
                  type="button"
                  key={parcelle.id}
                  onClick={() => handleSelectParcelle(parcelle)}
                  className={`block w-full text-left p-3 sm:p-3.5 rounded-xl border cursor-pointer transition ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
                      : 'border-slate-200 hover:border-emerald-300 bg-white'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-1">
                    <h3 className="font-semibold text-slate-900 text-sm sm:text-base">
                      {parcelle.nom}
                    </h3>
                    <span className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {parcelle.pays}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-2">
                    <span className="flex items-center gap-1">
                      <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                      {parcelle.culture}
                    </span>
                    <span>{parcelle.superficieHa} ha</span>
                    <span className="font-medium text-emerald-700">NDVI : {parcelle.ndvi}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Fiche détaillée + données NASA POWER */}
          {selectedParcelle && (
            <div className="p-3 sm:p-4 bg-slate-900 text-white border-t border-slate-800">
              <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
                <div className="min-w-0">
                  <span className="text-xs text-emerald-400 font-medium">{selectedParcelle.id}</span>
                  <h3 className="font-bold text-sm sm:text-base truncate">{selectedParcelle.nom}</h3>
                </div>
                <span className="shrink-0 text-xs bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-md border border-emerald-500/30">
                  NDVI {selectedParcelle.ndvi}
                </span>
              </div>

              <div className="text-xs text-slate-400 mb-2 sm:mb-3 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  NASA POWER{nasaData ? ` · ${nasaData.date}` : ''}
                </span>
              </div>

              {loadingNasa ? (
                <div className="flex items-center justify-center py-3 text-emerald-400 gap-2 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Chargement satellite...
                </div>
              ) : nasaData ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-800 p-2 sm:p-2.5 rounded-lg">
                    <Thermometer className="w-4 h-4 text-orange-400 mx-auto mb-1" />
                    <div className="text-sm font-semibold">{fmt(nasaData.tempMax)}°C</div>
                    <div className="text-[10px] text-slate-400">Temp. max</div>
                  </div>
                  <div className="bg-slate-800 p-2 sm:p-2.5 rounded-lg">
                    <CloudRain className="w-4 h-4 text-sky-400 mx-auto mb-1" />
                    <div className="text-sm font-semibold">{fmt(nasaData.rain)} mm</div>
                    <div className="text-[10px] text-slate-400">Pluie</div>
                  </div>
                  <div className="bg-slate-800 p-2 sm:p-2.5 rounded-lg">
                    <Sun className="w-4 h-4 text-yellow-400 mx-auto mb-1" />
                    <div className="text-sm font-semibold">{fmt(nasaData.solar)}</div>
                    <div className="text-[10px] text-slate-400">MJ/m²/j</div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-slate-400 text-center py-2">
                  Données indisponibles pour cette date.
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}














// import React, { useState, useEffect, useMemo } from 'react';
// import {
//   MapContainer, TileLayer, Polygon, Polyline, CircleMarker,
//   Marker, Popup, useMap, useMapEvents,
// } from 'react-leaflet';
// import L from 'leaflet';
// import 'leaflet/dist/leaflet.css';
// import {
//   Sprout, MapPin, Layers, Search, Navigation, Plus, Undo2,
//   Check, X, Trash2, Download,
// } from 'lucide-react';

// // Correction de l'icône par défaut de Leaflet avec React
// delete (L.Icon.Default.prototype as any)._getIconUrl;
// L.Icon.Default.mergeOptions({
//   iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
//   iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
//   shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
// });

// /* ────────────────────────────────────────────────────────────
//  * Types
//  * ──────────────────────────────────────────────────────────── */
// type LatLng = [number, number];

// interface Parcelle {
//   id: string;
//   nom: string;
//   pays: string;
//   culture: string;
//   superficieHa: number;
//   center: LatLng;
//   polygon: LatLng[];
//   createdAt: string;
// }

// type View =
//   | { kind: 'center'; center: LatLng; zoom: number; key: number }
//   | { kind: 'bounds'; points: LatLng[]; key: number };

// /* ────────────────────────────────────────────────────────────
//  * Stockage — localStorage pour l'instant.
//  * Pour passer à une base de données plus tard, il suffira de
//  * remplacer ces deux fonctions par des appels API.
//  * ──────────────────────────────────────────────────────────── */
// const STORAGE_KEY = 'agrikonnect.parcelles.v1';

// function loadParcelles(): Parcelle[] {
//   try {
//     const raw = localStorage.getItem(STORAGE_KEY);
//     return raw ? (JSON.parse(raw) as Parcelle[]) : [];
//   } catch {
//     return [];
//   }
// }

// function saveParcelles(list: Parcelle[]) {
//   try {
//     localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
//   } catch (e) {
//     console.error('Impossible de sauvegarder les parcelles', e);
//   }
// }

// /* ────────────────────────────────────────────────────────────
//  * Utilitaires géométriques (sans dépendance externe)
//  * ──────────────────────────────────────────────────────────── */
// const EARTH_RADIUS = 6378137; // mètres

// // Superficie d'un polygone sur la sphère, en hectares
// function areaHectares(points: LatLng[]): number {
//   if (points.length < 3) return 0;
//   const rad = (d: number) => (d * Math.PI) / 180;
//   let sum = 0;
//   for (let i = 0; i < points.length; i++) {
//     const [lat1, lng1] = points[i];
//     const [lat2, lng2] = points[(i + 1) % points.length];
//     sum += rad(lng2 - lng1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
//   }
//   const m2 = Math.abs((sum * EARTH_RADIUS * EARTH_RADIUS) / 2);
//   return Math.round((m2 / 10000) * 100) / 100;
// }

// function centroid(points: LatLng[]): LatLng {
//   const n = points.length;
//   const lat = points.reduce((s, p) => s + p[0], 0) / n;
//   const lng = points.reduce((s, p) => s + p[1], 0) / n;
//   return [lat, lng];
// }

// function newId(): string {
//   return typeof crypto !== 'undefined' && 'randomUUID' in crypto
//     ? crypto.randomUUID()
//     : `P-${Date.now()}`;
// }

// // Export GeoJSON (utile pour migrer plus tard vers une base de données)
// function exportGeoJSON(list: Parcelle[]) {
//   const geojson = {
//     type: 'FeatureCollection',
//     features: list.map((p) => ({
//       type: 'Feature',
//       properties: {
//         id: p.id, nom: p.nom, pays: p.pays,
//         culture: p.culture, superficieHa: p.superficieHa,
//       },
//       geometry: {
//         type: 'Polygon',
//         // GeoJSON = [lng, lat]
//         coordinates: [[...p.polygon, p.polygon[0]].map(([lat, lng]) => [lng, lat])],
//       },
//     })),
//   };
//   const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/geo+json' });
//   const url = URL.createObjectURL(blob);
//   const a = document.createElement('a');
//   a.href = url;
//   a.download = 'parcelles.geojson';
//   a.click();
//   URL.revokeObjectURL(url);
// }

// const AFRICA_CENTER: LatLng = [2.5, 21.0];
// const AFRICA_ZOOM = 3;

// const CULTURES = [
//   'Manioc', 'Maïs', 'Riz', 'Arachide', 'Plantain', 'Cacao',
//   'Café', 'Légumes feuilles', 'Oliviers', 'Autre',
// ];

// /* ────────────────────────────────────────────────────────────
//  * Composants de carte
//  * ──────────────────────────────────────────────────────────── */
// function MapController({ view }: { view: View }) {
//   const map = useMap();

//   useEffect(() => {
//     if (view.kind === 'center') {
//       map.flyTo(view.center, view.zoom, { duration: 1.2 });
//     } else {
//       map.flyToBounds(L.latLngBounds(view.points), {
//         padding: [40, 40],
//         maxZoom: 17,
//         duration: 1.2,
//       });
//     }
//   }, [view, map]);

//   // Recalcule la taille quand la mise en page change (mobile, rotation...)
//   useEffect(() => {
//     const observer = new ResizeObserver(() => map.invalidateSize());
//     observer.observe(map.getContainer());
//     return () => observer.disconnect();
//   }, [map]);

//   return null;
// }

// function DrawHandler({ active, onAddPoint }: { active: boolean; onAddPoint: (p: LatLng) => void }) {
//   useMapEvents({
//     click(e) {
//       if (active) onAddPoint([e.latlng.lat, e.latlng.lng]);
//     },
//   });
//   return null;
// }

// /* ────────────────────────────────────────────────────────────
//  * Page
//  * ──────────────────────────────────────────────────────────── */
// export default function MapPage({ embedded = false }: { embedded?: boolean }) {
//   const [parcelles, setParcelles] = useState<Parcelle[]>(() => loadParcelles());
//   const [selectedId, setSelectedId] = useState<string | null>(null);
//   const [view, setView] = useState<View>({ kind: 'center', center: AFRICA_CENTER, zoom: AFRICA_ZOOM, key: 0 });
//   const [mapLayer, setMapLayer] = useState<'street' | 'satellite'>('satellite');
//   const [searchTerm, setSearchTerm] = useState('');

//   // Dessin
//   const [drawing, setDrawing] = useState(false);
//   const [points, setPoints] = useState<LatLng[]>([]);
//   const [showForm, setShowForm] = useState(false);
//   const [form, setForm] = useState({ nom: '', pays: '', culture: CULTURES[0] });

//   useEffect(() => {
//     saveParcelles(parcelles);
//   }, [parcelles]);

//   const selected = parcelles.find((p) => p.id === selectedId) ?? null;
//   const drawnArea = useMemo(() => areaHectares(points), [points]);

//   const term = searchTerm.toLowerCase();
//   const filtered = parcelles.filter(
//     (p) =>
//       p.nom.toLowerCase().includes(term) ||
//       p.pays.toLowerCase().includes(term) ||
//       p.culture.toLowerCase().includes(term)
//   );

//   const focusParcelle = (p: Parcelle) => {
//     setSelectedId(p.id);
//     setView({ kind: 'bounds', points: p.polygon, key: Date.now() });
//   };

//   const resetView = () => {
//     setSelectedId(null);
//     setView({ kind: 'center', center: AFRICA_CENTER, zoom: AFRICA_ZOOM, key: Date.now() });
//   };

//   const startDrawing = () => {
//     setSelectedId(null);
//     setPoints([]);
//     setShowForm(false);
//     setForm({ nom: '', pays: '', culture: CULTURES[0] });
//     setDrawing(true);
//   };

//   const cancelDrawing = () => {
//     setDrawing(false);
//     setShowForm(false);
//     setPoints([]);
//   };

//   const finishDrawing = () => {
//     if (points.length >= 3) setShowForm(true);
//   };

//   const submitParcelle = (e: React.FormEvent) => {
//     e.preventDefault();
//     if (points.length < 3 || !form.nom.trim()) return;

//     const parcelle: Parcelle = {
//       id: newId(),
//       nom: form.nom.trim(),
//       pays: form.pays.trim(),
//       culture: form.culture,
//       superficieHa: drawnArea,
//       center: centroid(points),
//       polygon: points,
//       createdAt: new Date().toISOString(),
//     };

//     setParcelles((prev) => [parcelle, ...prev]);
//     cancelDrawing();
//     focusParcelle(parcelle);
//   };

//   const deleteParcelle = (id: string) => {
//     if (!window.confirm('Supprimer cette parcelle ?')) return;
//     setParcelles((prev) => prev.filter((p) => p.id !== id));
//     if (selectedId === id) setSelectedId(null);
//   };

//   return (
//     <div
//       className={`flex flex-col ${embedded ? 'h-full' : 'h-[100dvh]'} bg-slate-50 text-slate-800 font-sans`}
//     >
//       {/* En-tête (masqué en mode intégré) */}
//       {!embedded && (
//         <header className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-6 sm:py-3 bg-emerald-900 text-white shadow-md z-20">
//           <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
//             <div className="p-1.5 sm:p-2 bg-emerald-500 rounded-lg shrink-0">
//               <Sprout className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
//             </div>
//             <div className="min-w-0">
//               <h1 className="text-base sm:text-xl font-bold tracking-tight truncate">AgriKonnect Africa</h1>
//               <p className="hidden sm:block text-xs text-emerald-200 truncate">
//                 Mes parcelles sur la carte
//               </p>
//             </div>
//           </div>
//           <button
//             onClick={resetView}
//             aria-label="Vue continentale"
//             className="flex items-center gap-2 px-2.5 py-2 sm:px-3 sm:py-1.5 text-sm bg-emerald-800 hover:bg-emerald-700 rounded-md transition shrink-0"
//           >
//             <Navigation className="w-4 h-4" />
//             <span className="hidden sm:inline">Vue Continentale</span>
//           </button>
//         </header>
//       )}

//       <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
//         {/* ───────── Carte ───────── */}
//         <main className="relative order-1 md:order-2 h-[45%] md:h-auto md:flex-1 shrink-0 md:shrink min-h-[240px]">
//           {/* Fond de carte */}
//           <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-[1000] flex items-center gap-0.5 sm:gap-1 p-1 bg-white rounded-lg shadow-md border border-slate-200">
//             <Layers className="hidden sm:block w-4 h-4 text-slate-400 ml-2" />
//             {(['satellite', 'street'] as const).map((l) => (
//               <button
//                 key={l}
//                 onClick={() => setMapLayer(l)}
//                 className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition ${
//                   mapLayer === l ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
//                 }`}
//               >
//                 {l === 'satellite' ? 'Satellite' : 'Carte'}
//               </button>
//             ))}
//           </div>

//           {embedded && (
//             <button
//               onClick={resetView}
//               aria-label="Vue continentale"
//               className="absolute bottom-6 left-2.5 sm:left-4 z-[1000] flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-white text-slate-700 rounded-lg shadow-md border border-slate-200 hover:bg-slate-50 transition"
//             >
//               <Navigation className="w-4 h-4" />
//               <span className="hidden sm:inline">Vue continentale</span>
//             </button>
//           )}

//           {/* Bandeau d'aide pendant le dessin */}
//           {drawing && !showForm && (
//             <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 z-[1000] max-w-[60%] px-3 py-2 text-xs bg-emerald-700 text-white rounded-lg shadow-md">
//               Touchez la carte pour placer les coins de la parcelle.
//               <div className="mt-0.5 font-semibold">
//                 {points.length} point{points.length > 1 ? 's' : ''}
//                 {points.length >= 3 ? ` · ${drawnArea} ha` : ''}
//               </div>
//             </div>
//           )}

//           <MapContainer
//             center={AFRICA_CENTER}
//             zoom={AFRICA_ZOOM}
//             className={`w-full h-full ${drawing ? 'cursor-crosshair' : ''}`}
//             scrollWheelZoom={!embedded}
//             dragging={!(embedded && L.Browser.mobile)}
//           >
//             <MapController view={view} />
//             <DrawHandler active={drawing && !showForm} onAddPoint={(p) => setPoints((prev) => [...prev, p])} />

//             {mapLayer === 'satellite' ? (
//               <TileLayer
//                 key="satellite"
//                 attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
//                 url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
//               />
//             ) : (
//               <TileLayer
//                 key="street"
//                 attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
//                 url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
//               />
//             )}

//             {/* Parcelles enregistrées */}
//             {parcelles.map((p) => (
//               <React.Fragment key={p.id}>
//                 <Polygon
//                   positions={p.polygon}
//                   pathOptions={{
//                     color: '#059669',
//                     fillColor: '#10b981',
//                     fillOpacity: selectedId === p.id ? 0.5 : 0.3,
//                     weight: selectedId === p.id ? 3 : 2,
//                   }}
//                   eventHandlers={{ click: () => !drawing && focusParcelle(p) }}
//                 />
//                 <Marker position={p.center} eventHandlers={{ click: () => !drawing && focusParcelle(p) }}>
//                   <Popup>
//                     <div className="text-sm">
//                       <strong>{p.nom}</strong>
//                       {p.pays && (
//                         <div className="flex items-center gap-1 text-slate-600 mt-1">
//                           <MapPin className="w-3 h-3" />
//                           {p.pays}
//                         </div>
//                       )}
//                       <div className="mt-1">{p.culture} · {p.superficieHa} ha</div>
//                     </div>
//                   </Popup>
//                 </Marker>
//               </React.Fragment>
//             ))}

//             {/* Aperçu du tracé en cours */}
//             {drawing && points.length > 0 && (
//               <>
//                 {points.length >= 3 ? (
//                   <Polygon
//                     positions={points}
//                     pathOptions={{ color: '#f59e0b', fillColor: '#fbbf24', fillOpacity: 0.3, weight: 2, dashArray: '6 6' }}
//                   />
//                 ) : (
//                   <Polyline positions={points} pathOptions={{ color: '#f59e0b', weight: 2, dashArray: '6 6' }} />
//                 )}
//                 {points.map((p, i) => (
//                   <CircleMarker
//                     key={i}
//                     center={p}
//                     radius={6}
//                     pathOptions={{ color: '#fff', fillColor: '#f59e0b', fillOpacity: 1, weight: 2 }}
//                   />
//                 ))}
//               </>
//             )}
//           </MapContainer>
//         </main>

//         {/* ───────── Panneau (liste / formulaire) ───────── */}
//         <aside className="order-2 md:order-1 flex flex-1 min-h-0 flex-col w-full md:w-96 md:flex-none bg-white border-t md:border-t-0 md:border-r border-slate-200 z-10 md:shadow-lg">
//           {drawing ? (
//             /* ----- Mode dessin ----- */
//             <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3">
//               <div className="flex items-center justify-between">
//                 <h2 className="text-sm font-semibold text-slate-900">Nouvelle parcelle</h2>
//                 <button onClick={cancelDrawing} aria-label="Annuler" className="p-1.5 text-slate-400 hover:text-slate-700">
//                   <X className="w-5 h-5" />
//                 </button>
//               </div>

//               {!showForm ? (
//                 <>
//                   <p className="text-sm text-slate-600">
//                     Placez au moins <strong>3 points</strong> autour de votre parcelle, puis validez.
//                   </p>
//                   <div className="text-sm text-slate-500">
//                     {points.length} point{points.length > 1 ? 's' : ''}
//                     {points.length >= 3 && <> · superficie estimée <strong className="text-slate-800">{drawnArea} ha</strong></>}
//                   </div>
//                   <div className="flex gap-2">
//                     <button
//                       onClick={() => setPoints((prev) => prev.slice(0, -1))}
//                       disabled={points.length === 0}
//                       className="flex items-center gap-1.5 px-3 py-2 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
//                     >
//                       <Undo2 className="w-4 h-4" /> Annuler le point
//                     </button>
//                     <button
//                       onClick={finishDrawing}
//                       disabled={points.length < 3}
//                       className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-40"
//                     >
//                       <Check className="w-4 h-4" /> Terminer le tracé
//                     </button>
//                   </div>
//                 </>
//               ) : (
//                 <form onSubmit={submitParcelle} className="space-y-3">
//                   <div className="text-sm text-slate-500">
//                     Superficie : <strong className="text-slate-800">{drawnArea} ha</strong>
//                   </div>

//                   <label className="block text-xs font-medium text-slate-600">
//                     Nom de la parcelle *
//                     <input
//                       required
//                       value={form.nom}
//                       onChange={(e) => setForm({ ...form, nom: e.target.value })}
//                       placeholder="Ex. Champ du village"
//                       className="mt-1 w-full px-3 py-2 text-base md:text-sm bg-slate-100 border border-transparent rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
//                     />
//                   </label>

//                   <label className="block text-xs font-medium text-slate-600">
//                     Pays
//                     <input
//                       value={form.pays}
//                       onChange={(e) => setForm({ ...form, pays: e.target.value })}
//                       placeholder="Ex. Tunisie"
//                       className="mt-1 w-full px-3 py-2 text-base md:text-sm bg-slate-100 border border-transparent rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
//                     />
//                   </label>

//                   <label className="block text-xs font-medium text-slate-600">
//                     Culture
//                     <select
//                       value={form.culture}
//                       onChange={(e) => setForm({ ...form, culture: e.target.value })}
//                       className="mt-1 w-full px-3 py-2 text-base md:text-sm bg-slate-100 border border-transparent rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
//                     >
//                       {CULTURES.map((c) => (
//                         <option key={c} value={c}>{c}</option>
//                       ))}
//                     </select>
//                   </label>

//                   <div className="flex gap-2 pt-1">
//                     <button
//                       type="button"
//                       onClick={() => setShowForm(false)}
//                       className="px-3 py-2 text-sm border border-slate-200 rounded-lg hover:bg-slate-50"
//                     >
//                       Retour
//                     </button>
//                     <button
//                       type="submit"
//                       className="flex-1 px-3 py-2 text-sm font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
//                     >
//                       Enregistrer la parcelle
//                     </button>
//                   </div>
//                 </form>
//               )}
//             </div>
//           ) : (
//             /* ----- Mode liste ----- */
//             <>
//               <div className="p-3 sm:p-4 border-b border-slate-100 space-y-2.5">
//                 <button
//                   onClick={startDrawing}
//                   className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
//                 >
//                   <Plus className="w-4 h-4" /> Ajouter une parcelle
//                 </button>
//                 <div className="relative">
//                   <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
//                   <input
//                     type="text"
//                     placeholder="Rechercher un pays, une culture..."
//                     value={searchTerm}
//                     onChange={(e) => setSearchTerm(e.target.value)}
//                     className="w-full pl-9 pr-4 py-2 text-base md:text-sm bg-slate-100 border border-transparent rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none transition"
//                   />
//                 </div>
//               </div>

//               <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2.5 sm:space-y-3">
//                 <div className="flex items-center justify-between">
//                   <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
//                     Mes parcelles ({filtered.length})
//                   </h2>
//                   {parcelles.length > 0 && (
//                     <button
//                       onClick={() => exportGeoJSON(parcelles)}
//                       className="flex items-center gap-1 text-xs text-slate-500 hover:text-emerald-700"
//                     >
//                       <Download className="w-3.5 h-3.5" /> GeoJSON
//                     </button>
//                   )}
//                 </div>

//                 {parcelles.length === 0 && (
//                   <p className="text-sm text-slate-400 py-6 text-center">
//                     Aucune parcelle pour l'instant. Cliquez sur « Ajouter une parcelle » pour tracer la première.
//                   </p>
//                 )}
//                 {parcelles.length > 0 && filtered.length === 0 && (
//                   <p className="text-sm text-slate-400 py-6 text-center">Aucune parcelle trouvée.</p>
//                 )}

//                 {filtered.map((p) => {
//                   const isSelected = selectedId === p.id;
//                   return (
//                     <div
//                       key={p.id}
//                       className={`rounded-xl border transition ${
//                         isSelected
//                           ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
//                           : 'border-slate-200 hover:border-emerald-300 bg-white'
//                       }`}
//                     >
//                       <button
//                         type="button"
//                         onClick={() => focusParcelle(p)}
//                         className="block w-full text-left p-3 sm:p-3.5"
//                       >
//                         <div className="flex justify-between items-start gap-2 mb-1">
//                           <h3 className="font-semibold text-slate-900 text-sm sm:text-base">{p.nom}</h3>
//                           {p.pays && (
//                             <span className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
//                               {p.pays}
//                             </span>
//                           )}
//                         </div>
//                         <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-2">
//                           <span className="flex items-center gap-1">
//                             <Sprout className="w-3.5 h-3.5 text-emerald-600" />
//                             {p.culture}
//                           </span>
//                           <span>{p.superficieHa} ha</span>
//                         </div>
//                       </button>
//                       {isSelected && (
//                         <div className="px-3 pb-3 sm:px-3.5 sm:pb-3.5">
//                           <button
//                             onClick={() => deleteParcelle(p.id)}
//                             className="flex items-center gap-1.5 text-xs text-red-600 hover:text-red-700"
//                           >
//                             <Trash2 className="w-3.5 h-3.5" /> Supprimer
//                           </button>
//                         </div>
//                       )}
//                     </div>
//                   );
//                 })}
//               </div>
//             </>
//           )}
//         </aside>
//       </div>
//     </div>
//   );
// }