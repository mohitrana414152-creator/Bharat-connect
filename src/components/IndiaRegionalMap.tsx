import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Phone, RotateCcw, Search, Users, Video } from 'lucide-react';
import type { UserProfile } from '../types';

export interface RegionalMapPin {
  id: string;
  label: string;
  subtitle?: string;
  position: { lat: number; lng: number };
  state?: string;
  district?: string;
  callerCount: number;
  isMyLocation?: boolean;
}

interface IndiaRegionalMapProps {
  apiKey: string;
  selectedState: string;
  selectedDistrict: string;
  preferredGender: 'any' | 'male' | 'female';
  myGender?: string;
  filteredUsers: UserProfile[];
  onSelectRegion?: (state: string, district?: string) => void;
  onStartLiveMatch?: (
    mode: 'audio' | 'video' | 'chat',
    region?: {
      state?: string;
      district?: string;
      preferredGender?: 'any' | 'male' | 'female';
      myGender?: string;
    }
  ) => void;
}

const INDIA_DEFAULT_CENTER = { lat: 22.9734, lng: 78.6569 };
const INDIA_DEFAULT_ZOOM = 5;

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err || '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

interface PinMarkerProps {
  pin: RegionalMapPin;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
}

const RegionMarkerPin: React.FC<PinMarkerProps> = ({
  pin,
  isSelected,
  onSelect,
  onClose,
  onVoiceCall,
  onVideoCall,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={pin.position}
        title={pin.label}
        onClick={onSelect}
      >
        <Pin
          background={pin.isMyLocation ? '#16A34A' : '#6C4DFF'}
          borderColor={pin.isMyLocation ? '#14532D' : '#10152F'}
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.25 : 1.05}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 space-y-2">
            <div>
              <p className="font-display text-sm font-bold text-slate-900 leading-snug">
                {pin.label}
              </p>
              {pin.subtitle && (
                <p className="text-[11px] text-slate-500 leading-snug mt-0.5">{pin.subtitle}</p>
              )}
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700">
                <Users className="h-3 w-3" />
                <span>
                  {pin.callerCount} {pin.callerCount === 1 ? 'person' : 'people'} matching filters
                </span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200">
              <button
                type="button"
                onClick={onVoiceCall}
                className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
              >
                <Phone className="h-3 w-3" />
                <span>Voice</span>
              </button>
              <button
                type="button"
                onClick={onVideoCall}
                className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#6C4DFF] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#5938EE]"
              >
                <Video className="h-3 w-3" />
                <span>Video</span>
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const IndiaMapCanvas: React.FC<Omit<IndiaRegionalMapProps, 'apiKey'>> = ({
  selectedState,
  selectedDistrict,
  preferredGender,
  myGender,
  filteredUsers,
  onStartLiveMatch,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const loadingStatus = useApiLoadingStatus();

  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [pins, setPins] = useState<RegionalMapPin[]>([]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  // Session-scoped in-memory lookup cache (no persistence > 30 days)
  const geocodeCacheRef = useRef<Record<string, { lat: number; lng: number; address?: string }>>({});

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      setStatusError('Unable to authorize Google Maps right now.');
    } else if (loadingStatus === APILoadingStatus.FAILED) {
      setStatusError('Unable to load Google Maps. Please check your network connection.');
    } else if (loadingStatus === APILoadingStatus.LOADED) {
      setStatusError(null);
    }
  }, [loadingStatus]);

  const countForRegion = useCallback(
    (state?: string, district?: string) => {
      return filteredUsers.filter((u) => {
        if (state && state !== 'All' && u.state !== state) return false;
        if (district && district !== 'All' && u.district !== district) return false;
        return true;
      }).length;
    },
    [filteredUsers]
  );

  const focusPlaceByText = useCallback(
    async (
      query: string,
      meta: { id: string; label: string; state?: string; district?: string; zoom: number }
    ) => {
      if (!placesLib || !placesLib.Place?.searchByText) return;
      const cacheKey = query.trim().toLowerCase();
      const cached = geocodeCacheRef.current[cacheKey];

      if (cached) {
        const pin: RegionalMapPin = {
          id: meta.id,
          label: meta.label,
          subtitle: cached.address,
          position: { lat: cached.lat, lng: cached.lng },
          state: meta.state,
          district: meta.district,
          callerCount: countForRegion(meta.state, meta.district),
        };
        setPins((prev) => {
          const others = prev.filter((p) => p.id !== pin.id);
          return [...others, pin];
        });
        setSelectedPinId(pin.id);
        map?.panTo(pin.position);
        map?.setZoom(meta.zoom);
        return;
      }

      setSearchingPlace(true);
      setStatusError(null);
      try {
        const response = await placesLib.Place.searchByText({
          textQuery: query,
          fields: ['location', 'displayName', 'formattedAddress'],
          region: 'IN',
          maxResultCount: 1,
        });
        const firstPlace = response.places?.[0];
        const loc = firstPlace?.location;
        if (!loc) {
          setStatusError(`No map location found for "${meta.label}".`);
          return;
        }
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const address = firstPlace.formattedAddress || firstPlace.displayName || meta.label;

        geocodeCacheRef.current[cacheKey] = { lat, lng, address };

        const pin: RegionalMapPin = {
          id: meta.id,
          label: meta.label,
          subtitle: address,
          position: { lat, lng },
          state: meta.state,
          district: meta.district,
          callerCount: countForRegion(meta.state, meta.district),
        };
        setPins((prev) => {
          const others = prev.filter((p) => p.id !== pin.id);
          return [...others, pin];
        });
        setSelectedPinId(pin.id);
        map?.panTo(pin.position);
        map?.setZoom(meta.zoom);
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setStatusError('Unable to locate that region right now. Please try again later.');
      } finally {
        setSearchingPlace(false);
      }
    },
    [placesLib, map, countForRegion]
  );

  // Sync map focus automatically when the user picks a State or District filter
  useEffect(() => {
    if (!placesLib || !map) return;
    if (selectedState === 'All') return;

    const hasDistrict = selectedDistrict && selectedDistrict !== 'All';
    const label = hasDistrict ? `${selectedDistrict}, ${selectedState}` : selectedState;
    const query = `${label}, India`;
    const zoom = hasDistrict ? 10 : 7;

    void focusPlaceByText(query, {
      id: `region_${label}`,
      label,
      state: selectedState,
      district: hasDistrict ? selectedDistrict : undefined,
      zoom,
    });
  }, [selectedState, selectedDistrict, placesLib, map, focusPlaceByText]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = placeQuery.trim();
    if (!trimmed) return;
    const query = trimmed.toLowerCase().includes('india') ? trimmed : `${trimmed}, India`;
    void focusPlaceByText(query, {
      id: `search_${trimmed.toLowerCase()}`,
      label: trimmed,
      state: selectedState !== 'All' ? selectedState : undefined,
      district: selectedDistrict !== 'All' ? selectedDistrict : undefined,
      zoom: 10,
    });
  };

  const handleUseMyLocation = () => {
    setStatusError(null);
    if (!navigator.geolocation) {
      setStatusError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const position = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const pin: RegionalMapPin = {
          id: 'my_live_location',
          label: 'Your Current Area',
          subtitle: 'Approximate area (never shared publicly)',
          position,
          state: selectedState !== 'All' ? selectedState : undefined,
          district: selectedDistrict !== 'All' ? selectedDistrict : undefined,
          callerCount: filteredUsers.length,
          isMyLocation: true,
        };
        setPins((prev) => [...prev.filter((p) => p.id !== pin.id), pin]);
        setSelectedPinId(pin.id);
        map?.panTo(position);
        map?.setZoom(11);
      },
      () => {
        setStatusError('Location permission was declined or unavailable.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleResetView = () => {
    setSelectedPinId(null);
    map?.panTo(INDIA_DEFAULT_CENTER);
    map?.setZoom(INDIA_DEFAULT_ZOOM);
  };

  const activePins = useMemo(
    () =>
      pins.map((p) => ({
        ...p,
        callerCount: p.isMyLocation
          ? filteredUsers.length
          : countForRegion(p.state, p.district),
      })),
    [pins, filteredUsers.length, countForRegion]
  );

  return (
    <div className="space-y-3">
      {/* Map Search & Controls Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <form onSubmit={handleManualSearch} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              placeholder="Search Indian city, district, or state on Google Maps..."
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:border-indigo-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searchingPlace || !placeQuery.trim()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#6C4DFF] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#5938EE] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <MapPin className="h-4 w-4" />
            <span>{searchingPlace ? 'Finding...' : 'Locate'}</span>
          </button>
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap"
          >
            <LocateFixed className="h-4 w-4" />
            <span>My Location</span>
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset map to India view"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>India View</span>
          </button>
        </div>
      </div>

      {statusError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300"
        >
          {statusError}
        </div>
      )}

      {/* Explicit sized container required so map never collapses to 0x0 */}
      <div className="h-[430px] sm:h-[490px] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={INDIA_DEFAULT_CENTER}
          defaultZoom={INDIA_DEFAULT_ZOOM}
          gestureHandling="greedy"
          style={{ width: '100%', height: '100%' }}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          {activePins.map((pin) => (
            <RegionMarkerPin
              key={pin.id}
              pin={pin}
              isSelected={selectedPinId === pin.id}
              onSelect={() => setSelectedPinId(pin.id)}
              onClose={() => setSelectedPinId(null)}
              onVoiceCall={() =>
                onStartLiveMatch?.('audio', {
                  state: pin.state,
                  district: pin.district,
                  preferredGender,
                  myGender,
                })
              }
              onVideoCall={() =>
                onStartLiveMatch?.('video', {
                  state: pin.state,
                  district: pin.district,
                  preferredGender,
                  myGender,
                })
              }
            />
          ))}
        </GoogleMap>
      </div>
    </div>
  );
};

export const IndiaRegionalMap: React.FC<IndiaRegionalMapProps> = ({ apiKey, ...rest }) => {
  if (!apiKey) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <MapPin className="mx-auto h-7 w-7 text-indigo-600 dark:text-indigo-400" />
        <p className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
          Google Maps is initializing
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Map view activates automatically once the Google Maps API key is loaded.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['places', 'marker']} language="en" region="IN">
      <IndiaMapCanvas {...rest} />
    </APIProvider>
  );
};
