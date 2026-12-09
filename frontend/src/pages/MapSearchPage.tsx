import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Compass,
  List,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { fetchProperties } from '../services/apiClient';
import { Property, PropertyCategory } from '../types';
import { formatArea, formatINR } from '../utils/format';
import { EmptyState, ErrorState, PropertyCardSkeleton, SafeImage } from '../components/StateViews';

const CITY_FILTERS = ['All India', 'Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'];

// Geographic bounding box roughly covering Peninsular & Northern India for crisp SVG coordinate projection
const INDIA_BOUNDS = {
  minLat: 11.5,
  maxLat: 30.2,
  minLng: 71.0,
  maxLng: 81.5,
};

function projectToPercent(lat: number, lng: number) {
  const x =
    ((lng - INDIA_BOUNDS.minLng) / (INDIA_BOUNDS.maxLng - INDIA_BOUNDS.minLng)) * 78 + 11;
  const y =
    ((INDIA_BOUNDS.maxLat - lat) / (INDIA_BOUNDS.maxLat - INDIA_BOUNDS.minLat)) * 78 + 11;
  return {
    left: `${Math.min(92, Math.max(8, x))}%`,
    top: `${Math.min(90, Math.max(10, y))}%`,
  };
}

export const MapSearchPage: React.FC = () => {
  const [city, setCity] = useState('All India');
  const [category, setCategory] = useState<PropertyCategory | ''>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');

  const query = useQuery({
    queryKey: ['map-properties', city, category],
    queryFn: () =>
      fetchProperties({
        city: city === 'All India' ? undefined : city,
        category: category || undefined,
        pageSize: 24,
        page: 1,
      }),
  });

  const properties = query.data?.items || [];

  const activeProperty: Property | undefined = useMemo(() => {
    if (properties.length === 0) return undefined;
    return properties.find((p) => p.id === selectedId) || properties[0];
  }, [properties, selectedId]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Filter Strip */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D5] pb-5 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202321]">
            Interactive Map Discovery
          </h1>
          <p className="text-xs text-[#5A5F5B]">
            Click any INR price pin to inspect architectural details and neighborhood coordinates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CITY_FILTERS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCity(c);
                setSelectedId(null);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                city === c
                  ? 'bg-[#315C49] text-white'
                  : 'border border-[#E5E0D5] bg-white text-[#202321] hover:border-[#315C49]'
              }`}
            >
              {c}
            </button>
          ))}

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PropertyCategory | '')}
            aria-label="Filter by property type"
            className="rounded-full border border-[#E5E0D5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="">All Categories</option>
            <option value="Apartment">Apartment</option>
            <option value="Villa">Villa</option>
            <option value="Penthouse">Penthouse</option>
            <option value="Row House">Row House</option>
            <option value="Heritage Home">Heritage Home</option>
            <option value="Studio">Studio</option>
          </select>
        </div>
      </div>

      {/* Mobile Switcher */}
      <div className="mt-4 flex gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileView('map')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold ${
            mobileView === 'map'
              ? 'bg-[#315C49] text-white'
              : 'border border-[#E5E0D5] bg-white text-[#202321]'
          }`}
        >
          <MapIcon className="h-4 w-4" />
          Map View
        </button>
        <button
          type="button"
          onClick={() => setMobileView('list')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold ${
            mobileView === 'list'
              ? 'bg-[#315C49] text-white'
              : 'border border-[#E5E0D5] bg-white text-[#202321]'
          }`}
        >
          <List className="h-4 w-4" />
          Listings ({properties.length})
        </button>
      </div>

      {/* Split Workspace */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List Column */}
        <div
          className={`space-y-4 lg:col-span-5 lg:max-h-[680px] lg:overflow-y-auto lg:pr-2 ${
            mobileView === 'list' ? 'block' : 'hidden lg:block'
          }`}
        >
          {query.isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <PropertyCardSkeleton key={idx} />
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState
              message={(query.error as Error).message}
              onRetry={() => query.refetch()}
            />
          ) : properties.length === 0 ? (
            <EmptyState
              title="No residences on map"
              description="Try clearing the city or category filter to view all pinned listings."
              actionLabel="Show All India"
              onAction={() => {
                setCity('All India');
                setCategory('');
              }}
            />
          ) : (
            properties.map((prop) => {
              const selected = activeProperty?.id === prop.id;
              return (
                <div
                  key={prop.id}
                  onClick={() => setSelectedId(prop.id)}
                  className={`cursor-pointer overflow-hidden rounded-2xl border bg-white p-3.5 transition ${
                    selected
                      ? 'border-[#315C49] ring-2 ring-[#315C49]/20 shadow-md'
                      : 'border-[#E5E0D5] hover:border-[#315C49]/40'
                  }`}
                >
                  <div className="flex gap-4">
                    <SafeImage
                      src={prop.images[0]}
                      alt={prop.title}
                      className="h-24 w-28 shrink-0 rounded-xl object-cover"
                    />
                    <div className="flex flex-1 flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#315C49]">
                            {prop.category}
                          </span>
                          <span className="text-[11px] text-[#5A5F5B]">{prop.city}</span>
                        </div>
                        <h3 className="mt-0.5 truncate text-sm font-bold text-[#202321]">
                          {prop.title}
                        </h3>
                        <p className="truncate text-xs text-[#5A5F5B]">{prop.locality}</p>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-sm font-extrabold text-[#202321]">
                          {formatINR(prop.priceInr)}
                        </span>
                        <Link
                          to={`/properties/${prop.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#315C49] hover:underline"
                        >
                          Details
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Interactive Map Column */}
        <div
          className={`lg:col-span-7 ${
            mobileView === 'map' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="relative h-[560px] lg:h-[680px] overflow-hidden rounded-3xl border border-[#E5E0D5] bg-[#E5E2D8]">
            {/* Zoomable Cartographic SVG Layer */}
            <div
              className="relative h-full w-full transition-transform duration-300 ease-out"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            >
              <svg
                className="h-full w-full"
                viewBox="0 0 900 720"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
              >
                {/* Sea / Backdrop */}
                <rect width="900" height="720" fill="#DDE6E3" />
                {/* Stylized Indian Subcontinent Silhouette */}
                <path
                  d="M270 70 L450 55 L610 130 L700 245 L645 360 L545 480 L455 645 L370 675 L305 520 L225 365 L155 245 L205 140 Z"
                  fill="#F3F0E8"
                  stroke="#D3CCC0"
                  strokeWidth="2"
                />
                {/* Topographic contour lines */}
                <g stroke="#E6E1D6" strokeWidth="1.5" fill="none">
                  <path d="M220 200 Q410 165 600 220" />
                  <path d="M240 310 Q420 280 580 330" />
                  <path d="M280 430 Q430 400 520 450" />
                </g>
                {/* Subtle city corridor labels */}
                <text x="415" y="135" fill="#8C918D" fontSize="11" fontWeight="600">
                  DELHI NCR
                </text>
                <text x="195" y="375" fill="#8C918D" fontSize="11" fontWeight="600">
                  MUMBAI & PUNE
                </text>
                <text x="455" y="425" fill="#8C918D" fontSize="11" fontWeight="600">
                  HYDERABAD
                </text>
                <text x="275" y="495" fill="#8C918D" fontSize="11" fontWeight="600">
                  GOA
                </text>
                <text x="415" y="575" fill="#8C918D" fontSize="11" fontWeight="600">
                  BENGALURU
                </text>
              </svg>

              {/* Property Price Pins */}
              {properties.map((prop) => {
                const pos = projectToPercent(prop.coordinates.lat, prop.coordinates.lng);
                const isSelected = activeProperty?.id === prop.id;
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => setSelectedId(prop.id)}
                    style={{ left: pos.left, top: pos.top }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-3 py-1.5 text-xs font-bold shadow-lg transition-all ${
                      isSelected
                        ? 'z-20 scale-110 bg-[#202321] text-[#F8F7F4] ring-4 ring-[#315C49]/40'
                        : 'z-10 bg-[#315C49] text-white hover:scale-105 hover:bg-[#202321]'
                    }`}
                  >
                    {formatINR(prop.priceInr)}
                  </button>
                );
              })}
            </div>

            {/* Map Top Controls */}
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-[#202321] shadow-sm backdrop-blur-sm">
              <Compass className="h-4 w-4 text-[#315C49]" />
              <span>{properties.length} Verified Coordinates</span>
            </div>

            <div className="absolute right-4 top-4 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.2).toFixed(1)))}
                aria-label="Zoom in"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E0D5] bg-white text-[#202321] shadow-sm hover:bg-[#F8F7F4]"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, +(z - 0.2).toFixed(1)))}
                aria-label="Zoom out"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E0D5] bg-white text-[#202321] shadow-sm hover:bg-[#F8F7F4]"
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>

            {/* Active Pin Floating Preview Card */}
            {activeProperty && (
              <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-[#E5E0D5] bg-white/95 p-4 shadow-2xl backdrop-blur-md sm:left-4 sm:right-auto sm:w-96">
                <div className="flex gap-3.5">
                  <SafeImage
                    src={activeProperty.images[0]}
                    alt={activeProperty.title}
                    className="h-24 w-28 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#315C49]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{activeProperty.verification}</span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-bold text-[#202321]">
                      {activeProperty.title}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#5A5F5B]">
                      <MapPin className="h-3 w-3 shrink-0 text-[#315C49]" />
                      {activeProperty.locality}, {activeProperty.city}
                    </p>
                    <p className="mt-1 text-xs text-[#5A5F5B]">
                      {activeProperty.bedrooms} BHK • {formatArea(activeProperty.areaSqFt)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#F0ECE3] pt-3">
                  <span className="text-base font-extrabold text-[#202321]">
                    {formatINR(activeProperty.priceInr)}
                  </span>
                  <Link
                    to={`/properties/${activeProperty.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#315C49] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#264839]"
                  >
                    View Residence
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
