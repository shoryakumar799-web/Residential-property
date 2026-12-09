import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ALL_AMENITIES } from '../data/fixtures';
import { fetchProperties } from '../services/apiClient';
import { FurnishingType, PropertyCategory, SearchFilters } from '../types';
import { PropertyCard } from '../components/PropertyCard';
import { EmptyState, ErrorState, PropertyCardSkeleton } from '../components/StateViews';

const CITIES = ['Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'];
const CATEGORIES: PropertyCategory[] = [
  'Apartment',
  'Villa',
  'Penthouse',
  'Row House',
  'Heritage Home',
  'Studio',
];
const FURNISHING_TYPES: FurnishingType[] = [
  'Fully Furnished',
  'Semi-Furnished',
  'Unfurnished',
];

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const filters: SearchFilters = useMemo(() => {
    const amenitiesRaw = searchParams.get('amenities');
    return {
      city: searchParams.get('city') || '',
      locality: searchParams.get('locality') || '',
      minBudget: searchParams.get('minBudget') ? Number(searchParams.get('minBudget')) : undefined,
      maxBudget: searchParams.get('maxBudget') ? Number(searchParams.get('maxBudget')) : undefined,
      category: (searchParams.get('category') as PropertyCategory) || '',
      bedrooms: searchParams.get('bedrooms') ? Number(searchParams.get('bedrooms')) : '',
      bathrooms: searchParams.get('bathrooms') ? Number(searchParams.get('bathrooms')) : '',
      minArea: searchParams.get('minArea') ? Number(searchParams.get('minArea')) : undefined,
      maxArea: searchParams.get('maxArea') ? Number(searchParams.get('maxArea')) : undefined,
      furnishing: (searchParams.get('furnishing') as FurnishingType) || '',
      amenities: amenitiesRaw ? amenitiesRaw.split(',').filter(Boolean) : [],
      sortBy: (searchParams.get('sortBy') as SearchFilters['sortBy']) || 'featured',
      page: Number(searchParams.get('page')) || 1,
      pageSize: 6,
    };
  }, [searchParams]);

  const [budgetError, setBudgetError] = useState('');
  const [areaError, setAreaError] = useState('');

  const updateParam = (key: string, value: string | number | undefined) => {
    const next = new URLSearchParams(searchParams);
    if (value === undefined || value === '' || value === 0) {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
    if (key !== 'page') {
      next.set('page', '1');
    }
    setSearchParams(next);
  };

  const handleBudgetChange = (bound: 'minBudget' | 'maxBudget', raw: string) => {
    const num = raw ? Number(raw) : undefined;
    const minVal = bound === 'minBudget' ? num : filters.minBudget;
    const maxVal = bound === 'maxBudget' ? num : filters.maxBudget;
    if (minVal && maxVal && minVal > maxVal) {
      setBudgetError('Minimum budget cannot exceed maximum budget.');
    } else {
      setBudgetError('');
    }
    updateParam(bound, num);
  };

  const handleAreaChange = (bound: 'minArea' | 'maxArea', raw: string) => {
    const num = raw ? Number(raw) : undefined;
    const minVal = bound === 'minArea' ? num : filters.minArea;
    const maxVal = bound === 'maxArea' ? num : filters.maxArea;
    if (minVal && maxVal && minVal > maxVal) {
      setAreaError('Minimum area cannot exceed maximum area.');
    } else {
      setAreaError('');
    }
    updateParam(bound, num);
  };

  const toggleAmenity = (amenity: string) => {
    const current = filters.amenities || [];
    const nextList = current.includes(amenity)
      ? current.filter((a) => a !== amenity)
      : [...current, amenity];
    updateParam('amenities', nextList.join(','));
  };

  const clearAllFilters = () => {
    setBudgetError('');
    setAreaError('');
    setSearchParams({});
  };

  const query = useQuery({
    queryKey: ['search-properties', filters],
    queryFn: () => fetchProperties(filters),
  });

  const activeFilterCount = [
    filters.city,
    filters.locality,
    filters.minBudget,
    filters.maxBudget,
    filters.category,
    filters.bedrooms,
    filters.bathrooms,
    filters.minArea,
    filters.maxArea,
    filters.furnishing,
    ...(filters.amenities || []),
  ].filter(Boolean).length;

  const filterSidebar = (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-[#E5E0D5] pb-4">
        <h2 className="text-base font-bold text-[#202321]">Refine Search</h2>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#315C49] hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset ({activeFilterCount})
          </button>
        )}
      </div>

      {/* City Search */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          City
        </label>
        <select
          value={filters.city || ''}
          onChange={(e) => updateParam('city', e.target.value)}
          className="mt-2 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm font-medium text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
        >
          <option value="">All Cities</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Locality Search */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          Locality / Neighborhood
        </label>
        <input
          type="text"
          value={filters.locality || ''}
          onChange={(e) => updateParam('locality', e.target.value)}
          placeholder="e.g. Worli, Indiranagar, Jor Bagh"
          className="mt-2 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] placeholder-[#8C908C] focus:border-[#315C49] focus:bg-white focus:outline-none"
        />
      </div>

      {/* Min & Max Budget */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          Budget Range (INR)
        </label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <select
            aria-label="Minimum Budget"
            value={filters.minBudget || ''}
            onChange={(e) => handleBudgetChange('minBudget', e.target.value)}
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-2.5 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="">Min (Any)</option>
            <option value="10000000">₹1 Cr</option>
            <option value="25000000">₹2.5 Cr</option>
            <option value="50000000">₹5 Cr</option>
            <option value="75000000">₹7.5 Cr</option>
            <option value="100000000">₹10 Cr</option>
          </select>
          <select
            aria-label="Maximum Budget"
            value={filters.maxBudget || ''}
            onChange={(e) => handleBudgetChange('maxBudget', e.target.value)}
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-2.5 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="">Max (Any)</option>
            <option value="30000000">₹3 Cr</option>
            <option value="50000000">₹5 Cr</option>
            <option value="100000000">₹10 Cr</option>
            <option value="150000000">₹15 Cr</option>
            <option value="250000000">₹25 Cr</option>
          </select>
        </div>
        {budgetError && <p className="mt-1.5 text-xs text-red-600">{budgetError}</p>}
      </div>

      {/* Property Category */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          Property Category
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => updateParam('category', active ? '' : cat)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[#315C49] text-white'
                    : 'border border-[#E5E0D5] bg-[#F8F7F4] text-[#202321] hover:border-[#315C49]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bedroom & Bathroom Count */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
            Bedrooms
          </label>
          <select
            value={filters.bedrooms || ''}
            onChange={(e) => updateParam('bedrooms', e.target.value)}
            className="mt-2 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="">Any</option>
            <option value="1">1 BHK</option>
            <option value="2">2 BHK</option>
            <option value="3">3 BHK</option>
            <option value="4">4+ BHK</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
            Min Bathrooms
          </label>
          <select
            value={filters.bathrooms || ''}
            onChange={(e) => updateParam('bathrooms', e.target.value)}
            className="mt-2 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="">Any</option>
            <option value="2">2+ Baths</option>
            <option value="3">3+ Baths</option>
            <option value="4">4+ Baths</option>
            <option value="5">5+ Baths</option>
          </select>
        </div>
      </div>

      {/* Area Range */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          Area Range (sq.ft.)
        </label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            step={100}
            value={filters.minArea || ''}
            onChange={(e) => handleAreaChange('minArea', e.target.value)}
            placeholder="Min sq.ft."
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
          />
          <input
            type="number"
            min={0}
            step={100}
            value={filters.maxArea || ''}
            onChange={(e) => handleAreaChange('maxArea', e.target.value)}
            placeholder="Max sq.ft."
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
          />
        </div>
        {areaError && <p className="mt-1.5 text-xs text-red-600">{areaError}</p>}
      </div>

      {/* Furnishing */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          Furnishing
        </label>
        <select
          value={filters.furnishing || ''}
          onChange={(e) => updateParam('furnishing', e.target.value)}
          className="mt-2 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm font-medium text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
        >
          <option value="">Any Furnishing</option>
          {FURNISHING_TYPES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      {/* Amenities */}
      <div>
        <label className="block text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
          Amenities
        </label>
        <div className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-1">
          {ALL_AMENITIES.map((amenity) => {
            const checked = (filters.amenities || []).includes(amenity);
            return (
              <label
                key={amenity}
                className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#202321]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleAmenity(amenity)}
                  className="h-4 w-4 rounded border-[#D5CFC2] text-[#315C49] accent-[#315C49]"
                />
                <span>{amenity}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D5] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
            Residential Discovery
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#202321]">
            Search Residences
          </h1>
          <p className="mt-1 text-sm text-[#5A5F5B]">
            {query.data
              ? `Showing ${query.data.items.length} of ${query.data.total} verified sample residences`
              : 'Filtering curated residential inventory...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-white px-4 py-2 text-xs font-semibold text-[#202321] lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-[#315C49]" />
            Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs font-semibold text-[#5A5F5B]">
              Sort by:
            </label>
            <select
              id="sort-select"
              value={filters.sortBy || 'featured'}
              onChange={(e) => updateParam('sortBy', e.target.value)}
              className="rounded-full border border-[#E5E0D5] bg-white px-4 py-2 text-xs font-semibold text-[#202321] focus:border-[#315C49] focus:outline-none"
            >
              <option value="featured">Featured First</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="area-desc">Area: Largest First</option>
              <option value="newest">Newest Listed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24 rounded-2xl border border-[#E5E0D5] bg-white p-5">
            {filterSidebar}
          </div>
        </aside>

        {/* Results Column */}
        <div className="lg:col-span-9">
          {query.isLoading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <PropertyCardSkeleton key={idx} />
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState
              message={(query.error as Error).message}
              onRetry={() => query.refetch()}
            />
          ) : query.data && query.data.items.length === 0 ? (
            <EmptyState
              title="No matching residences found"
              description="Adjust your budget range, bedroom count, or amenity selections to discover more verified properties."
              actionLabel="Reset All Filters"
              onAction={clearAllFilters}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {query.data?.items.map((property) => (
                  <PropertyCard key={property.id} property={property} />
                ))}
              </div>

              {/* Pagination */}
              {query.data && query.data.totalPages > 1 && (
                <div className="mt-10 flex items-center justify-between border-t border-[#E5E0D5] pt-6">
                  <p className="text-xs font-medium text-[#5A5F5B]">
                    Page {query.data.page} of {query.data.totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={query.data.page <= 1}
                      onClick={() => updateParam('page', query.data!.page - 1)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202321] transition hover:border-[#315C49] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Prev
                    </button>

                    {Array.from({ length: query.data.totalPages }).map((_, i) => {
                      const pageNum = i + 1;
                      const active = pageNum === query.data!.page;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => updateParam('page', pageNum)}
                          className={`h-9 w-9 rounded-full text-xs font-semibold transition ${
                            active
                              ? 'bg-[#315C49] text-white'
                              : 'border border-[#E5E0D5] bg-white text-[#202321] hover:border-[#315C49]'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      disabled={query.data.page >= query.data.totalPages}
                      onClick={() => updateParam('page', query.data!.page + 1)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202321] transition hover:border-[#315C49] disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs lg:hidden">
          <div className="h-full w-full max-w-sm overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-bold text-[#202321]">Search Filters</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded-full p-1.5 text-[#5A5F5B] hover:bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterSidebar}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="mt-6 w-full rounded-full bg-[#315C49] py-3 text-sm font-semibold text-white"
            >
              Show {query.data?.total ?? ''} Residences
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
