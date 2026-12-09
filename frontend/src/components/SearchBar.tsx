import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building, IndianRupee, MapPin, Search } from 'lucide-react';
import { PropertyCategory } from '../types';

const CITIES = ['Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'];
const CATEGORIES: PropertyCategory[] = [
  'Apartment',
  'Villa',
  'Penthouse',
  'Row House',
  'Heritage Home',
  'Studio',
];

const BUDGET_OPTIONS = [
  { label: 'Any Budget', value: '' },
  { label: 'Up to ₹3 Cr', value: '30000000' },
  { label: 'Up to ₹5 Cr', value: '50000000' },
  { label: 'Up to ₹10 Cr', value: '100000000' },
  { label: 'Up to ₹15 Cr', value: '150000000' },
  { label: 'Up to ₹25 Cr', value: '250000000' },
];

export const SearchBar: React.FC<{ variant?: 'hero' | 'compact' }> = ({ variant = 'hero' }) => {
  const navigate = useNavigate();
  const [city, setCity] = useState('');
  const [locality, setLocality] = useState('');
  const [category, setCategory] = useState<string>('');
  const [maxBudget, setMaxBudget] = useState('');
  const [bedrooms, setBedrooms] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (city) params.set('city', city);
    if (locality.trim()) params.set('locality', locality.trim());
    if (category) params.set('category', category);
    if (maxBudget) params.set('maxBudget', maxBudget);
    if (bedrooms) params.set('bedrooms', bedrooms);
    navigate(`/search?${params.toString()}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl border border-[#E5E0D5] bg-white/95 p-3 shadow-[0_24px_60px_-15px_rgba(32,35,33,0.18)] backdrop-blur-md ${
        variant === 'hero' ? 'sm:p-4' : ''
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F0ECE3] px-2 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[#315C49] px-3 py-1 text-xs font-semibold text-[#F8F7F4]">
            Buy Residential
          </span>
          <span className="text-xs font-medium text-[#5A5F5B]">
            100% Verified Resale & Developer Inventory
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/map')}
          className="text-xs font-semibold text-[#315C49] hover:underline"
        >
          Switch to Map Search →
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        {/* City */}
        <div className="lg:col-span-3">
          <label className="mb-1 block px-2 text-[11px] font-semibold tracking-wider text-[#5A5F5B] uppercase">
            City
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#315C49]" />
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              aria-label="Select City"
              className="w-full appearance-none rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] py-2.5 pl-9 pr-8 text-sm font-medium text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            >
              <option value="">All Cities</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Locality */}
        <div className="lg:col-span-3">
          <label className="mb-1 block px-2 text-[11px] font-semibold tracking-wider text-[#5A5F5B] uppercase">
            Locality or Project
          </label>
          <input
            type="text"
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            placeholder="e.g. Worli, Indiranagar, Assagao"
            className="w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] placeholder-[#8B8F8B] focus:border-[#315C49] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Category */}
        <div className="lg:col-span-2">
          <label className="mb-1 block px-2 text-[11px] font-semibold tracking-wider text-[#5A5F5B] uppercase">
            Property Type
          </label>
          <div className="relative">
            <Building className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#315C49]" />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Select Property Category"
              className="w-full appearance-none rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] py-2.5 pl-9 pr-6 text-sm font-medium text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            >
              <option value="">All Types</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Budget */}
        <div className="lg:col-span-2">
          <label className="mb-1 block px-2 text-[11px] font-semibold tracking-wider text-[#5A5F5B] uppercase">
            Max Budget
          </label>
          <div className="relative">
            <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#315C49]" />
            <select
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              aria-label="Maximum Budget"
              className="w-full appearance-none rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] py-2.5 pl-8 pr-6 text-sm font-medium text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            >
              {BUDGET_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bedrooms + Submit */}
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
          <div className="w-24 shrink-0">
            <label className="mb-1 block px-1 text-[11px] font-semibold tracking-wider text-[#5A5F5B] uppercase">
              BHK
            </label>
            <select
              value={bedrooms}
              onChange={(e) => setBedrooms(e.target.value)}
              aria-label="Bedrooms"
              className="w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-2.5 py-2.5 text-sm font-medium text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            >
              <option value="">Any</option>
              <option value="1">1 BHK</option>
              <option value="2">2 BHK</option>
              <option value="3">3 BHK</option>
              <option value="4">4+ BHK</option>
            </select>
          </div>

          <button
            type="submit"
            className="flex h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#315C49] px-4 text-sm font-semibold text-[#F8F7F4] transition hover:bg-[#264839]"
          >
            <Search className="h-4 w-4" />
            <span className="lg:hidden xl:inline">Search</span>
          </button>
        </div>
      </div>
    </form>
  );
};
