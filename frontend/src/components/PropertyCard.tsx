import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bath,
  BedDouble,
  Heart,
  MapPin,
  Maximize2,
  ShieldCheck,
} from 'lucide-react';
import { Property } from '../types';
import { formatArea, formatFullINR, formatINR } from '../utils/format';
import { useMarketplace } from '../context/MarketplaceContext';
import { SafeImage } from './StateViews';

interface PropertyCardProps {
  property: Property;
  compact?: boolean;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({ property, compact = false }) => {
  const { isFavorite, toggleFavorite } = useMarketplace();
  const favorited = isFavorite(property.id);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E5E0D5] bg-white transition-all duration-300 hover:-translate-y-1 hover:border-[#315C49]/40 hover:shadow-[0_18px_40px_-15px_rgba(32,35,33,0.12)]">
      {/* Property Image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EFECE5]">
        <Link to={`/properties/${property.id}`} className="block h-full w-full">
          <SafeImage
            src={property.images[0]}
            alt={property.title}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </Link>

        {/* Top Badges */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[#202321]/85 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#F8F7F4] backdrop-blur-sm">
              {property.category}
            </span>
            {property.verification !== 'Pending Review' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#315C49]/95 px-2.5 py-1 text-[11px] font-medium text-[#F8F7F4] backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5" />
                {property.verification === 'RERA & Title Verified' ? 'RERA Verified' : 'Verified'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(property.id, property.title);
            }}
            aria-label={favorited ? 'Remove from favorites' : 'Save to favorites'}
            className={`pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
              favorited
                ? 'border-[#315C49] bg-[#315C49] text-white'
                : 'border-white/60 bg-white/85 text-[#202321] hover:bg-white hover:text-[#315C49]'
            }`}
          >
            <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Bottom subtle fixture tag when in fixture mode */}
        {property.isFixture && (
          <span className="pointer-events-none absolute bottom-2.5 left-3 rounded bg-black/55 px-2 py-0.5 text-[10px] font-medium tracking-wider text-white/90 uppercase backdrop-blur-sm">
            Sample Fixture
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className={`flex flex-1 flex-col ${compact ? 'p-4' : 'p-5'}`}>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#5A5F5B]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#315C49]" />
          <span className="truncate">
            {property.locality}, {property.city}
          </span>
        </div>

        <Link
          to={`/properties/${property.id}`}
          className="mt-1.5 block text-lg font-semibold leading-snug text-[#202321] transition-colors group-hover:text-[#315C49] line-clamp-1"
        >
          {property.title}
        </Link>

        {/* Key Specs */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[#F0ECE3] py-3 text-xs font-medium text-[#202321]">
          <div className="flex items-center gap-1.5">
            <BedDouble className="h-4 w-4 text-[#315C49]" strokeWidth={1.75} />
            <span>
              {property.bedrooms} {property.bedrooms === 1 ? 'Bed' : 'Beds'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Bath className="h-4 w-4 text-[#315C49]" strokeWidth={1.75} />
            <span>
              {property.bathrooms} {property.bathrooms === 1 ? 'Bath' : 'Baths'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Maximize2 className="h-3.5 w-3.5 text-[#315C49]" strokeWidth={1.75} />
            <span className="truncate">{formatArea(property.areaSqFt)}</span>
          </div>
        </div>

        {/* Price & Action */}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="text-xl font-bold tracking-tight text-[#202321]" title={formatFullINR(property.priceInr)}>
              {formatINR(property.priceInr)}
            </p>
            <p className="text-[11px] font-medium text-[#5A5F5B]">
              ₹{new Intl.NumberFormat('en-IN').format(property.pricePerSqFt)} / sq.ft.
            </p>
          </div>

          <Link
            to={`/properties/${property.id}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F8F7F4] px-4 py-2 text-xs font-semibold text-[#315C49] ring-1 ring-[#315C49]/25 transition hover:bg-[#315C49] hover:text-[#F8F7F4]"
          >
            View Details
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
};
