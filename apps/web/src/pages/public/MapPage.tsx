import React, { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BadgeCheck, Info, Layers, Loader2, MapPin, Navigation, Search, Sprout } from 'lucide-react';

import { publicApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import type { MapFeature } from '@/services/types';

/**
 * Carte publique des exploitations — données RÉELLES V1 (`GET /public/map`).
 *
 * Audit WM-M8 :
 * - plus aucun appel direct du navigateur vers NASA POWER, ISRIC SoilGrids,
 *   Open-Meteo ou Open-Elevation : ces analyses relèvent du microservice
 *   géospatial (Bloc 2, V3) et transmettaient l'IP et la position du visiteur
 *   à des tiers non déclarés ;
 * - plus aucune parcelle fictive codée en dur : seules les exploitations
 *   publiées par leurs propriétaires sont affichées, à leur position APPROCHÉE
 *   (le serveur ne publie jamais de coordonnées exactes ni de contours) ;
 * - marqueurs dessinés (CircleMarker) : aucune image chargée depuis un CDN tiers.
 */

// Centrage officiel sur la République Démocratique du Congo (RDC)
const RDC_CENTER: [number, number] = [-4.0383, 21.7587];
const RDC_ZOOM = 6;
const ZOOM_EXPLOITATION = 11;
/** Plafond du serveur pour une requête de carte publique. */
const LIMITE_CARTE = 500;

const COULEUR_VERIFIEE = '#059669';
const COULEUR_DECLAREE = '#d97706';

function MapController({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(center, zoom, { duration: 1.4 });
  }, [center, zoom, map]);

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

/** GeoJSON est en [longitude, latitude] ; Leaflet attend [latitude, longitude]. */
const positionDe = (feature: MapFeature): [number, number] => [
  feature.geometry.coordinates[1],
  feature.geometry.coordinates[0],
];

export default function AgriKonnectRdcGeoIntelMap({ embedded = false }: { embedded?: boolean }) {
  const [selection, setSelection] = useState<MapFeature | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>(RDC_CENTER);
  const [mapZoom, setMapZoom] = useState<number>(RDC_ZOOM);
  const [mapLayer, setMapLayer] = useState<'satellite' | 'street'>('satellite');
  const [searchTerm, setSearchTerm] = useState('');

  const carte = useQuery({
    queryKey: queryKeys.public.map({ limit: LIMITE_CARTE }),
    queryFn: () => publicApi.map({ limit: LIMITE_CARTE }).then((resultat) => resultat.data),
  });
  const exploitations = useMemo(() => carte.data?.features ?? [], [carte.data]);

  const term = searchTerm.trim().toLowerCase();
  const filtrees = useMemo(
    () =>
      term
        ? exploitations.filter(({ properties: p }) =>
            [p.name, p.province ?? '', p.countryCode, ...p.crops].some((valeur) => valeur.toLowerCase().includes(term)),
          )
        : exploitations,
    [exploitations, term],
  );

  const choisir = (feature: MapFeature) => {
    setSelection(feature);
    setMapCenter(positionDe(feature));
    setMapZoom(ZOOM_EXPLOITATION);
  };

  const resetRdcView = () => {
    setSelection(null);
    // Nouveau tableau pour forcer le recentrage, même après un déplacement manuel
    setMapCenter([RDC_CENTER[0], RDC_CENTER[1]]);
    setMapZoom(RDC_ZOOM);
  };

  return (
    <div className={`flex flex-col ${embedded ? 'h-full' : 'h-[100dvh]'} bg-slate-50 text-slate-800 font-sans`}>
      {/* Barre de navigation supérieure (masquée en mode intégré) */}
      {!embedded && (
        <header className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-6 sm:py-3 bg-[#1B4332] text-white shadow-md z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2 bg-emerald-500 rounded-lg shrink-0">
              <Sprout className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold tracking-tight truncate">AgriKonnect Africa · Carte des exploitations</h1>
              <p className="hidden sm:block text-xs text-emerald-200 truncate">
                Exploitations publiées par leurs propriétaires · positions approchées
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetRdcView}
            aria-label="Vue RDC"
            className="flex items-center gap-2 px-2.5 py-2 sm:px-3 sm:py-1.5 text-sm bg-emerald-800 hover:bg-emerald-700 rounded-md transition shrink-0"
          >
            <Navigation className="w-4 h-4" />
            <span className="hidden sm:inline">Vue RDC</span>
          </button>
        </header>
      )}

      {/* Mobile : carte en haut, liste dessous. Desktop : liste à gauche, carte à droite */}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
        {/* Carte interactive centrée sur la RDC */}
        <main className="relative order-1 md:order-2 h-[45%] md:h-auto md:flex-1 shrink-0 md:shrink min-h-[220px]">
          {/* Sélecteur de fond de carte */}
          <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-[1000] flex items-center gap-0.5 sm:gap-1 p-1 bg-white rounded-lg shadow-md border border-slate-200">
            <Layers className="hidden sm:block w-4 h-4 text-slate-400 ml-2" />
            <button
              type="button"
              onClick={() => setMapLayer('satellite')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition ${
                mapLayer === 'satellite' ? 'bg-[#1B4332] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Satellite
            </button>
            <button
              type="button"
              onClick={() => setMapLayer('street')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition ${
                mapLayer === 'street' ? 'bg-[#1B4332] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Carte RDC
            </button>
          </div>

          {/* Bouton « Vue RDC » sur la carte (mode intégré) */}
          {embedded && (
            <button
              type="button"
              onClick={resetRdcView}
              aria-label="Vue RDC"
              className="absolute bottom-6 left-2.5 sm:left-4 z-[1000] flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-white text-slate-700 rounded-lg shadow-md border border-slate-200 hover:bg-slate-50 transition"
            >
              <Navigation className="w-4 h-4" />
              <span className="hidden sm:inline">Vue RDC</span>
            </button>
          )}

          <MapContainer
            center={RDC_CENTER}
            zoom={RDC_ZOOM}
            className="w-full h-full"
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
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
            )}

            {exploitations.map((feature) => {
              const p = feature.properties;
              const couleur = p.verified ? COULEUR_VERIFIEE : COULEUR_DECLAREE;
              return (
                <CircleMarker
                  key={p.slug}
                  center={positionDe(feature)}
                  radius={selection?.properties.slug === p.slug ? 10 : 7}
                  pathOptions={{ color: '#ffffff', weight: 2, fillColor: couleur, fillOpacity: 0.9 }}
                  eventHandlers={{ click: () => choisir(feature) }}
                >
                  <Popup>
                    <div className="text-sm">
                      <strong>{p.name}</strong>
                      <div className="flex items-center gap-1 text-slate-600 mt-1">
                        <MapPin className="w-3 h-3" />
                        {[p.province, p.countryCode].filter(Boolean).join(', ')}
                      </div>
                      {p.crops.length > 0 ? <div className="mt-1">{p.crops.join(' · ')}</div> : null}
                      <Link className="text-emerald-700 font-medium" to={`/public/farms/${encodeURIComponent(p.slug)}`}>
                        Voir la fiche
                      </Link>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
        </main>

        {/* Panneau latéral : exploitations publiques */}
        <aside className="order-2 md:order-1 flex flex-1 min-h-0 flex-col w-full md:w-96 md:flex-none bg-white border-t md:border-t-0 md:border-r border-slate-200 z-10 md:shadow-lg">
          {/* Recherche */}
          <div className="p-3 sm:p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher une exploitation, une province, une culture..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-base md:text-sm bg-slate-100 border border-transparent rounded-lg focus:bg-white focus:border-emerald-600 focus:outline-none transition"
              />
            </div>
          </div>

          {/* Liste des exploitations */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2.5 sm:space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Exploitations publiques ({carte.isSuccess ? filtrees.length : '…'})
            </h2>

            {carte.isLoading ? (
              <div className="flex items-center justify-center py-6 text-emerald-700 gap-2 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                Chargement des exploitations…
              </div>
            ) : carte.isError ? (
              <div className="text-sm text-slate-500 py-6 text-center">
                <p>La carte n’a pas pu être chargée.</p>
                <button type="button" onClick={() => void carte.refetch()} className="mt-2 text-emerald-700 font-medium">
                  Réessayer
                </button>
              </div>
            ) : filtrees.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                {exploitations.length === 0 ? 'Aucune exploitation publique pour le moment.' : 'Aucune exploitation ne correspond à ce filtre.'}
              </p>
            ) : (
              filtrees.map((feature) => {
                const p = feature.properties;
                const active = selection?.properties.slug === p.slug;
                return (
                  <button
                    type="button"
                    key={p.slug}
                    onClick={() => choisir(feature)}
                    className={`block w-full text-left p-3 sm:p-3.5 rounded-xl border cursor-pointer transition ${
                      active ? 'border-emerald-600 bg-emerald-50/60 shadow-sm' : 'border-slate-200 hover:border-emerald-400 bg-white'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-1">
                      <h3 className="min-w-0 font-semibold text-slate-900 text-sm sm:text-base">{p.name}</h3>
                      <span className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {p.province ?? p.countryCode}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-2">
                      {p.crops.length > 0 ? (
                        <span className="flex items-center gap-1">
                          <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                          {p.crops.join(' · ')}
                        </span>
                      ) : null}
                      {p.totalAreaHa !== null ? <span>{p.totalAreaHa} ha</span> : null}
                      <span className={`flex items-center gap-1 font-medium ${p.verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {p.verified ? <BadgeCheck className="w-3.5 h-3.5" /> : null}
                        {p.verified ? 'Vérifiée' : 'Déclarée'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Exploitation sélectionnée : données publiées uniquement */}
          {selection && (
            <div className="p-3 sm:p-4 bg-slate-900 text-white border-t border-slate-800">
              <span className="text-xs text-emerald-400 font-medium">
                {[selection.properties.province, selection.properties.countryCode].filter(Boolean).join(' · ')}
              </span>
              <h3 className="font-bold text-sm sm:text-base">{selection.properties.name}</h3>
              <Link
                to={`/public/farms/${encodeURIComponent(selection.properties.slug)}`}
                className="inline-block mt-2 text-sm font-medium text-emerald-300 hover:text-emerald-200"
              >
                Ouvrir la fiche de l’exploitation →
              </Link>
            </div>
          )}

          {/* Provenance explicite */}
          <div className="flex items-start gap-1.5 p-3 text-[10px] text-slate-500 border-t border-slate-100">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>
              Source : AgriKonnect Africa (GET /public/map). Positions approchées : aucune coordonnée exacte ni aucun contour de parcelle
              n’est publié. « Vérifiée » signifie contrôlée par AgriKonnect ; « Déclarée », déclarée par le producteur.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
