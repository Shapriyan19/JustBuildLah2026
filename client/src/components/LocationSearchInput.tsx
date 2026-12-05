import React, { useEffect, useRef, useState } from 'react';
import { Bus, Crosshair, Home, Loader2, MapPin, Search, Train } from 'lucide-react';
import type { LatLng, SGSearchResult } from '../types';

export interface SelectedPlace {
  name: string;
  address: string;
  location: LatLng;
}

interface Props {
  label: string;
  placeholder: string;
  value: SelectedPlace;
  onChange: (place: SelectedPlace) => void;
  allowGps?: boolean;
  accent?: 'cyan' | 'amber';
}

export const LocationSearchInput: React.FC<Props> = ({
  label,
  placeholder,
  value,
  onChange,
  allowGps = false,
  accent = 'cyan',
}) => {
  const [query, setQuery] = useState(value.name);
  const [results, setResults] = useState<SGSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Sync external updates (e.g. clicking a quick destination chip)
  useEffect(() => {
    setQuery(value.name);
  }, [value.name]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced OneMap SG search
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/sg/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = (await res.json()) as { results: SGSearchResult[] };
          setResults(data.results ?? []);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => clearTimeout(timer);
  }, [query, open]);

  function handleSelect(item: SGSearchResult) {
    onChange({
      name: item.name,
      address: item.address,
      location: { lat: item.lat, lng: item.lng },
    });
    setQuery(item.name);
    setOpen(false);
  }

  function handleUseGps() {
    if (!('geolocation' in navigator)) return;
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        onChange({
          name: `My House GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
          address: `Live GPS (${lat}, ${lng})`,
          location: { lat, lng },
        });
        setGpsLoading(false);
        setOpen(false);
      },
      () => {
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  const borderFocus = accent === 'amber' ? 'focus:border-amber-400' : 'focus:border-cyan-400';

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block font-arcade text-xs uppercase text-slate-400 mb-1.5">
        {label}
      </label>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            className={`w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-8 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${borderFocus}`}
          />
          {loading && (
            <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
          )}
        </div>

        {allowGps && (
          <button
            type="button"
            onClick={handleUseGps}
            title="Use my current house GPS"
            className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-arcade font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {gpsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            GPS
          </button>
        )}
      </div>

      {value.address && (
        <p className="mt-1 text-[10px] text-slate-400 truncate">
          📍 {value.address} ({value.location.lat.toFixed(4)}, {value.location.lng.toFixed(4)})
        </p>
      )}

      {open && results.length > 0 && (
        <div className="absolute z-30 mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-800/80">
          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item)}
              className="w-full text-left px-3 py-2 hover:bg-slate-800 flex items-start gap-2.5 cursor-pointer transition"
            >
              <span className="mt-0.5 shrink-0">
                {item.category === 'mrt' ? (
                  <Train className="w-4 h-4 text-emerald-400" />
                ) : item.category === 'bus_stop' ? (
                  <Bus className="w-4 h-4 text-rose-400" />
                ) : item.category === 'landmark' ? (
                  <MapPin className="w-4 h-4 text-amber-400" />
                ) : (
                  <Home className="w-4 h-4 text-cyan-400" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-white truncate">
                  {item.name}
                  {item.postalCode && (
                    <span className="ml-1.5 text-[10px] font-arcade text-amber-300">
                      S({item.postalCode})
                    </span>
                  )}
                </span>
                <span className="block text-[10px] text-slate-400 truncate">{item.address}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
