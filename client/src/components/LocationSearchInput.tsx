import React, { useEffect, useRef, useState } from 'react';
import { Bus, Crosshair, Home, Loader2, MapPin, Search, Train } from 'lucide-react';
import type { LatLng, SGSearchResult } from '../types';

export interface SelectedPlace {
  name: string;
  address: string;
  location: LatLng;
}

interface Props {
  label?: string;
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
}) => {
  const [query, setQuery] = useState(value.name);
  const [results, setResults] = useState<SGSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(value.name);
  }, [value.name]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
          name: `Current Location (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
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

  return (
    <div ref={wrapperRef} className="relative">
      {label && (
        <label className="block font-arcade text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
          {label}
        </label>
      )}

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            className="w-full rounded-xl bg-[#22252B] border border-[#323640] pl-9 pr-8 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400 transition-colors"
          />
          {loading && (
            <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
          )}
        </div>

        {allowGps && (
          <button
            type="button"
            onClick={handleUseGps}
            title="Use current GPS"
            className="px-3 py-2.5 rounded-xl bg-[#22252B] hover:bg-[#2B2F37] border border-[#323640] text-zinc-200 text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            {gpsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5 text-[#4BCE97]" />
            )}
            GPS
          </button>
        )}
      </div>

      {value.address && (
        <p className="mt-1 text-[11px] text-zinc-500 truncate">{value.address}</p>
      )}

      {open && results.length > 0 && (
        <div className="absolute z-30 mt-1.5 w-full rounded-xl bg-[#1C1E23] border border-[#323640] shadow-2xl max-h-60 overflow-y-auto divide-y divide-[#282B33]">
          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item)}
              className="w-full text-left px-3 py-2.5 hover:bg-[#262931] flex items-start gap-2.5 cursor-pointer transition-colors"
            >
              <span className="mt-0.5 shrink-0">
                {item.category === 'mrt' ? (
                  <Train className="w-4 h-4 text-[#4BCE97]" />
                ) : item.category === 'bus_stop' ? (
                  <Bus className="w-4 h-4 text-[#E06C65]" />
                ) : item.category === 'landmark' ? (
                  <MapPin className="w-4 h-4 text-[#D4A039]" />
                ) : (
                  <Home className="w-4 h-4 text-zinc-400" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-zinc-100 truncate">
                  {item.name}
                  {item.postalCode && (
                    <span className="ml-1.5 text-[10px] font-mono-num text-zinc-400">
                      S({item.postalCode})
                    </span>
                  )}
                </span>
                <span className="block text-[11px] text-zinc-500 truncate">{item.address}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
