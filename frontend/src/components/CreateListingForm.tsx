import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, PlusCircle } from 'lucide-react';
import { ALL_AMENITIES } from '../data/fixtures';
import { createPropertyListing } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { FurnishingType, PropertyCategory } from '../types';

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Mumbai: { lat: 19.0176, lng: 72.8561 },
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  'New Delhi': { lat: 28.5672, lng: 77.21 },
  Goa: { lat: 15.5889, lng: 73.7684 },
  Hyderabad: { lat: 17.4239, lng: 78.4138 },
  Pune: { lat: 18.5314, lng: 73.8846 },
};

export const CreateListingForm: React.FC<{
  listedRole: 'Owner' | 'Partner Agent';
  onCreated?: () => void;
}> = ({ listedRole, onCreated }) => {
  const { user } = useAuth();
  const { pushToast } = useMarketplace();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [locality, setLocality] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState<PropertyCategory>('Apartment');
  const [bedrooms, setBedrooms] = useState(3);
  const [bathrooms, setBathrooms] = useState(3);
  const [areaSqFt, setAreaSqFt] = useState(2400);
  const [priceInr, setPriceInr] = useState(45000000);
  const [furnishing, setFurnishing] = useState<FurnishingType>('Semi-Furnished');
  const [reraId, setReraId] = useState('');
  const [description, setDescription] = useState('');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([
    'Power Backup',
    'Gated Security',
  ]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [createdSuccess, setCreatedSuccess] = useState(false);

  const mutation = useMutation({
    mutationFn: createPropertyListing,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      queryClient.invalidateQueries({ queryKey: ['search-properties'] });
      queryClient.invalidateQueries({ queryKey: ['buy-properties'] });
      queryClient.invalidateQueries({ queryKey: ['admin-properties'] });
      setCreatedSuccess(true);
      pushToast({
        title: 'Listing Submitted',
        description: `${created.title} has been added to sample fixture inventory.`,
        tone: 'success',
      });
      setTitle('');
      setLocality('');
      setAddress('');
      setDescription('');
      onCreated?.();
    },
  });

  const toggleAmenity = (item: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (title.trim().length < 6) errs.title = 'Title must be at least 6 characters.';
    if (locality.trim().length < 2) errs.locality = 'Locality is required.';
    if (address.trim().length < 8) errs.address = 'Please enter full street address.';
    if (areaSqFt < 300) errs.areaSqFt = 'Area must be at least 300 sq.ft.';
    if (priceInr < 1000000) errs.priceInr = 'Price must be at least ₹10,00,000.';
    if (description.trim().length < 25)
      errs.description = 'Description must be at least 25 characters.';

    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const coords = CITY_COORDS[city] || CITY_COORDS.Mumbai;

    mutation.mutate({
      title: title.trim(),
      city,
      locality: locality.trim(),
      address: address.trim(),
      category,
      bedrooms,
      bathrooms,
      areaSqFt,
      priceInr,
      furnishing,
      verification: reraId.trim() ? 'RERA & Title Verified' : 'Pending Review',
      reraId: reraId.trim() || undefined,
      images: [
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85',
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85',
      ],
      description: description.trim(),
      highlights: [
        `${bedrooms} BHK ${category} in ${locality.trim()}, ${city}`,
        `${areaSqFt} sq.ft. • ${furnishing}`,
      ],
      amenities: selectedAmenities,
      facing: 'East',
      floorInfo: 'Upper Residential Level',
      ageYears: 1,
      parkingSpots: 2,
      coordinates: {
        lat: coords.lat + (Math.random() - 0.5) * 0.04,
        lng: coords.lng + (Math.random() - 0.5) * 0.04,
      },
      listedBy: {
        id: user?.id || 'OWN-NEW',
        name: user?.name || 'STAYNEST Member',
        role: listedRole,
        agency: user?.agencyName,
        verified: true,
        phone: user?.phone || '',
        email: user?.email || '',
        responseTime: 'Typically replies within 1 hour',
        listingsCount: 1,
      },
      status: 'Active',
    });
  };

  return (
    <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
      <div className="flex items-center gap-2.5 border-b border-[#F0ECE3] pb-4">
        <PlusCircle className="h-5 w-5 text-[#315C49]" />
        <h2 className="text-lg font-bold text-[#202321]">
          Publish New Residential Listing
        </h2>
      </div>

      {createdSuccess && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#E8EFEA] px-4 py-3 text-xs font-semibold text-[#315C49]">
          <CheckCircle2 className="h-4 w-4" />
          Listing published to your sample inventory and searchable across STAYNEST!
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#202321]">Property Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Banyan Terrace Residence"
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
            {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
            >
              {Object.keys(CITY_COORDS).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#202321]">Locality</label>
            <input
              type="text"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g. Bandra West"
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
            {errors.locality && <p className="mt-1 text-xs text-red-600">{errors.locality}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">Full Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="14th Road, Bandra West, Mumbai"
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
            {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-[#202321]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PropertyCategory)}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2.5 text-xs font-semibold"
            >
              {['Apartment', 'Villa', 'Penthouse', 'Row House', 'Heritage Home', 'Studio'].map(
                (cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">Bedrooms</label>
            <input
              type="number"
              min={1}
              max={10}
              value={bedrooms}
              onChange={(e) => setBedrooms(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">Bathrooms</label>
            <input
              type="number"
              min={1}
              max={10}
              value={bathrooms}
              onChange={(e) => setBathrooms(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">Area (sq.ft.)</label>
            <input
              type="number"
              min={300}
              value={areaSqFt}
              onChange={(e) => setAreaSqFt(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2.5 text-sm"
            />
            {errors.areaSqFt && <p className="mt-1 text-xs text-red-600">{errors.areaSqFt}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-[#202321]">Price (INR)</label>
            <input
              type="number"
              min={1000000}
              step={500000}
              value={priceInr}
              onChange={(e) => setPriceInr(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm"
            />
            {errors.priceInr && <p className="mt-1 text-xs text-red-600">{errors.priceInr}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">Furnishing</label>
            <select
              value={furnishing}
              onChange={(e) => setFurnishing(e.target.value as FurnishingType)}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2.5 text-xs font-semibold"
            >
              <option value="Fully Furnished">Fully Furnished</option>
              <option value="Semi-Furnished">Semi-Furnished</option>
              <option value="Unfurnished">Unfurnished</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202321]">
              RERA ID (Optional)
            </label>
            <input
              type="text"
              value={reraId}
              onChange={(e) => setReraId(e.target.value)}
              placeholder="e.g. P51900048219"
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#202321]">
            Architectural Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe natural light, layout, materials, and neighborhood surroundings..."
            className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-red-600">{errors.description}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#202321]">Amenities</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {ALL_AMENITIES.slice(0, 8).map((amenity) => {
              const active = selectedAmenities.includes(amenity);
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenity(amenity)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[#315C49] text-white'
                      : 'border border-[#E5E0D5] bg-[#F8F7F4] text-[#202321]'
                  }`}
                >
                  {amenity}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-full bg-[#315C49] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
        >
          {mutation.isPending ? 'Publishing...' : 'Publish Listing'}
        </button>
      </form>
    </div>
  );
};
