import React from 'react';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';

interface NeighborhoodMapProps {
  title: string;
  locality: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
}

export const NeighborhoodMap: React.FC<NeighborhoodMapProps> = ({
  title,
  locality,
  city,
  address,
  lat,
  lng,
}) => {
  const osmUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E5E0D5] bg-white">
      {/* Stylized Architectural Neighborhood Map Canvas */}
      <div className="relative h-72 w-full overflow-hidden bg-[#EAE6DC]">
        {/* Architectural street grid pattern */}
        <svg
          className="h-full w-full"
          viewBox="0 0 800 320"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <rect width="800" height="320" fill="#EAE6DC" />
          {/* Parks & green belts */}
          <path d="M40 30 Q180 10 260 110 T420 90 L420 0 L40 0 Z" fill="#DCE6DC" />
          <circle cx="650" cy="240" r="95" fill="#DCE6DC" />
          {/* Secondary roads */}
          <g stroke="#F8F7F4" strokeWidth="6" fill="none">
            <path d="M0 95 L800 125" />
            <path d="M0 215 L800 190" />
            <path d="M170 0 L210 320" />
            <path d="M395 0 L410 320" />
            <path d="M610 0 L570 320" />
          </g>
          {/* Major arterial avenue */}
          <path
            d="M0 160 C 240 150, 520 175, 800 140"
            stroke="#FFFFFF"
            strokeWidth="12"
            fill="none"
          />
          <path
            d="M395 0 L410 320"
            stroke="#FFFFFF"
            strokeWidth="10"
            fill="none"
          />
          {/* Plot blocks */}
          <rect x="240" y="108" width="120" height="42" rx="6" fill="#E0DBD0" />
          <rect x="435" y="112" width="135" height="48" rx="6" fill="#E0DBD0" />
          <rect x="240" y="180" width="130" height="50" rx="6" fill="#E0DBD0" />
        </svg>

        {/* Center Marker */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#315C49] text-white shadow-xl ring-8 ring-[#315C49]/20">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="mt-2 rounded-xl border border-[#E5E0D5] bg-white/95 px-3.5 py-1.5 shadow-md backdrop-blur-sm">
            <p className="text-xs font-bold text-[#202321] whitespace-nowrap">{locality}</p>
            <p className="text-[10px] font-medium text-[#5A5F5B]">
              {lat.toFixed(4)}° N, {lng.toFixed(4)}° E
            </p>
          </div>
        </div>

        {/* Neighborhood labels */}
        <span className="absolute left-5 top-5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#315C49] shadow-xs">
          {title} • {city}
        </span>
      </div>

      {/* Address & External Map Link */}
      <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
            Verified Neighborhood Location
          </p>
          <p className="mt-1 text-sm font-medium text-[#202321]">{address}</p>
        </div>

        <a
          href={osmUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#315C49]/30 bg-[#F8F7F4] px-4 py-2 text-xs font-semibold text-[#315C49] transition hover:bg-[#315C49] hover:text-white"
        >
          <Navigation className="h-3.5 w-3.5" />
          Open in OpenStreetMap
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
};
