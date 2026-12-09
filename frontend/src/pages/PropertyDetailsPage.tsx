import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Bath,
  BedDouble,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileCheck2,
  Heart,
  Layers,
  Mail,
  MapPin,
  Maximize2,
  Phone,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  fetchPropertyById,
  fetchSimilarProperties,
  scheduleVisit,
} from '../services/apiClient';
import { useMarketplace } from '../context/MarketplaceContext';
import { useAuth } from '../context/AuthContext';
import {
  formatArea,
  formatFullINR,
  formatINR,
  isValidIndianPhone,
} from '../utils/format';
import {
  ErrorState,
  PropertyCardSkeleton,
  PropertyDetailSkeleton,
  SafeImage,
} from '../components/StateViews';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyInquiryForm } from '../components/PropertyInquiryForm';
import { NeighborhoodMap } from '../components/NeighborhoodMap';
import { VisitRequest } from '../types';

export const PropertyDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { isFavorite, toggleFavorite, pushToast } = useMarketplace();

  const [activePhoto, setActivePhoto] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);

  // Visit Form State
  const [visitorName, setVisitorName] = useState(user?.name || '');
  const [visitorPhone, setVisitorPhone] = useState(user?.phone || '');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredSlot, setPreferredSlot] = useState<VisitRequest['preferredSlot']>(
    'Morning (10 AM - 12 PM)'
  );
  const [visitType, setVisitType] = useState<VisitRequest['visitType']>('In-Person Tour');
  const [visitErrors, setVisitErrors] = useState<Record<string, string>>({});

  const propertyQuery = useQuery({
    queryKey: ['property', id],
    queryFn: () => fetchPropertyById(id!),
    enabled: Boolean(id),
  });

  const property = propertyQuery.data;

  const similarQuery = useQuery({
    queryKey: ['similar-properties', property?.id],
    queryFn: () => fetchSimilarProperties(property!),
    enabled: Boolean(property),
  });

  const visitMutation = useMutation({
    mutationFn: scheduleVisit,
    onSuccess: () => {
      setVisitModalOpen(false);
      pushToast({
        title: 'Visit Scheduled',
        description: `${visitType} requested for ${preferredDate} (${preferredSlot}).`,
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      pushToast({
        title: 'Unable to schedule visit',
        description: err.message,
        tone: 'error',
      });
    },
  });

  if (propertyQuery.isLoading) {
    return <PropertyDetailSkeleton />;
  }

  if (propertyQuery.isError || !property) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorState
          title="Residence Unavailable"
          message={(propertyQuery.error as Error)?.message || 'Listing not found.'}
          onRetry={() => propertyQuery.refetch()}
        />
        <div className="mt-6 text-center">
          <Link to="/search" className="text-sm font-semibold text-[#315C49] hover:underline">
            ← Return to Search Residences
          </Link>
        </div>
      </div>
    );
  }

  const favorited = isFavorite(property.id);

  const handleVisitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (visitorName.trim().length < 2) errs.visitorName = 'Visitor name is required.';
    if (!isValidIndianPhone(visitorPhone))
      errs.visitorPhone = 'Enter a valid 10-digit Indian mobile number.';
    if (!preferredDate) {
      errs.preferredDate = 'Please select a preferred date.';
    } else {
      const today = new Date().toISOString().split('T')[0];
      if (preferredDate < today) {
        errs.preferredDate = 'Visit date cannot be in the past.';
      }
    }

    setVisitErrors(errs);
    if (Object.keys(errs).length > 0) return;

    visitMutation.mutate({
      propertyId: property.id,
      propertyTitle: property.title,
      city: property.city,
      locality: property.locality,
      visitorName: visitorName.trim(),
      visitorPhone: visitorPhone.trim(),
      preferredDate,
      preferredSlot,
      visitType,
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div className="flex items-center gap-2 text-xs font-medium text-[#5A5F5B]">
          <Link to="/search" className="inline-flex items-center gap-1 hover:text-[#315C49]">
            <ArrowLeft className="h-3.5 w-3.5" />
            Search
          </Link>
          <span>/</span>
          <Link
            to={`/search?city=${encodeURIComponent(property.city)}`}
            className="hover:text-[#315C49]"
          >
            {property.city}
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#202321]">{property.locality}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => toggleFavorite(property.id, property.title)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
              favorited
                ? 'border-[#315C49] bg-[#315C49] text-white'
                : 'border-[#E5E0D5] bg-white text-[#202321] hover:border-[#315C49]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${favorited ? 'fill-current' : ''}`} />
            {favorited ? 'Shortlisted' : 'Save Residence'}
          </button>

          <button
            type="button"
            onClick={() => setInquiryModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-[#315C49] bg-white px-5 py-2 text-xs font-semibold text-[#315C49] transition hover:bg-[#E8EFEA]"
          >
            Inquire Now
          </button>

          <button
            type="button"
            onClick={() => setVisitModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#315C49] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#264839]"
          >
            <Calendar className="h-3.5 w-3.5" />
            Schedule Visit
          </button>
        </div>
      </div>

      {/* Image Gallery */}
      <section aria-label="Property Gallery" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="group relative aspect-[16/10] overflow-hidden rounded-2xl bg-[#EFECE5] lg:col-span-8 lg:aspect-auto lg:h-[440px]">
          <SafeImage
            src={property.images[activePhoto] || property.images[0]}
            alt={`${property.title} — Photo ${activePhoto + 1}`}
            className="h-full w-full cursor-pointer object-cover transition duration-500 group-hover:scale-[1.02]"
          />
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="absolute bottom-4 right-4 rounded-full bg-[#202321]/80 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-[#202321]"
          >
            View All {property.images.length} Photos
          </button>
          {property.isFixture && (
            <span className="absolute left-4 top-4 rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              Sample Fixture • {property.id}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 lg:col-span-4 lg:grid-cols-1 lg:grid-rows-3">
          {property.images.slice(0, 3).map((img, idx) => (
            <button
              key={img + idx}
              type="button"
              onClick={() => setActivePhoto(idx)}
              className={`relative overflow-hidden rounded-2xl border-2 transition ${
                activePhoto === idx
                  ? 'border-[#315C49]'
                  : 'border-transparent opacity-80 hover:opacity-100'
              }`}
            >
              <SafeImage
                src={img}
                alt={`${property.title} thumbnail ${idx + 1}`}
                className="h-24 w-full object-cover lg:h-full"
              />
            </button>
          ))}
        </div>
      </section>

      {/* Main Details + Sidebar */}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left 8 Columns */}
        <div className="space-y-10 lg:col-span-8">
          {/* Title & Price Header */}
          <div className="border-b border-[#E5E0D5] pb-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#202321] px-3 py-1 text-xs font-semibold text-[#F8F7F4]">
                {property.category}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E8EFEA] px-3 py-1 text-xs font-semibold text-[#315C49]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {property.verification}
              </span>
              <span className="rounded-full border border-[#E5E0D5] bg-white px-3 py-1 text-xs font-medium text-[#5A5F5B]">
                {property.furnishing}
              </span>
            </div>

            <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-[#202321] sm:text-4xl">
                  {property.title}
                </h1>
                <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-[#5A5F5B]">
                  <MapPin className="h-4 w-4 text-[#315C49]" />
                  {property.address}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-3xl font-extrabold text-[#315C49]" title={formatFullINR(property.priceInr)}>
                  {formatINR(property.priceInr)}
                </p>
                <p className="text-xs font-medium text-[#5A5F5B]">
                  ₹{new Intl.NumberFormat('en-IN').format(property.pricePerSqFt)} per sq.ft.
                </p>
              </div>
            </div>
          </div>

          {/* Property Specifications */}
          <section>
            <h2 className="text-xl font-bold text-[#202321]">Property Specifications</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: 'Bedrooms', value: `${property.bedrooms} BHK`, icon: BedDouble },
                { label: 'Bathrooms', value: `${property.bathrooms} Baths`, icon: Bath },
                { label: 'Carpet / Built-up', value: formatArea(property.areaSqFt), icon: Maximize2 },
                { label: 'Facing', value: property.facing, icon: Compass },
                { label: 'Floor & Elevation', value: property.floorInfo, icon: Layers },
                { label: 'Parking Bays', value: `${property.parkingSpots} Covered`, icon: Car },
                {
                  label: 'Property Age',
                  value: property.ageYears === 0 ? 'Newly Completed' : `${property.ageYears} Years`,
                  icon: Clock,
                },
                { label: 'Furnishing', value: property.furnishing, icon: Sparkles },
              ].map((spec) => {
                const Icon = spec.icon;
                return (
                  <div
                    key={spec.label}
                    className="rounded-2xl border border-[#E5E0D5] bg-white p-4"
                  >
                    <Icon className="h-4 w-4 text-[#315C49]" />
                    <p className="mt-2 text-[11px] font-semibold tracking-wider text-[#5A5F5B] uppercase">
                      {spec.label}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#202321]">{spec.value}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Full Description */}
          <section className="rounded-2xl border border-[#E5E0D5] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-bold text-[#202321]">Architectural Overview</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#454946] sm:text-base">
              {property.description}
            </p>

            <h3 className="mt-6 text-sm font-bold tracking-wider text-[#315C49] uppercase">
              Key Highlights
            </h3>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {property.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-[#202321]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#315C49]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Amenities */}
          <section>
            <h2 className="text-xl font-bold text-[#202321]">Amenities & Building Features</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {property.amenities.map((amenity) => (
                <div
                  key={amenity}
                  className="flex items-center gap-2.5 rounded-xl border border-[#E5E0D5] bg-white px-4 py-3 text-sm font-medium text-[#202321]"
                >
                  <Check className="h-4 w-4 text-[#315C49]" />
                  <span>{amenity}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Verification Details */}
          <section className="rounded-2xl border border-[#315C49]/25 bg-[#E8EFEA]/65 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#315C49] text-white">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#202321]">
                    Verification & Legal Readiness
                  </h2>
                  <p className="mt-1 text-xs text-[#5A5F5B]">
                    Status: <strong className="text-[#315C49]">{property.verification}</strong>
                    {property.reraId && ` • RERA ID: ${property.reraId}`}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#315C49]">
                14-Point Title Audit
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                'Chain of Title & Mutation Check',
                'Encumbrance & Mortgage Clearance',
                property.reraId ? 'RERA Filing Cross-Checked' : 'Municipal Occupancy Verified',
              ].map((check) => (
                <div
                  key={check}
                  className="flex items-center gap-2 rounded-xl bg-white/90 px-3.5 py-2.5 text-xs font-semibold text-[#202321]"
                >
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#315C49]" />
                  <span>{check}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Location Map */}
          <section>
            <h2 className="mb-4 text-xl font-bold text-[#202321]">Location & Neighborhood</h2>
            <NeighborhoodMap
              title={property.title}
              locality={property.locality}
              city={property.city}
              address={property.address}
              lat={property.coordinates.lat}
              lng={property.coordinates.lng}
            />
          </section>
        </div>

        {/* Right 4 Columns: Seller Info + Inquiry + Schedule Visit */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="sticky top-24 space-y-6">
            {/* Seller / Agent Card */}
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                    {property.listedBy.role}
                  </span>
                  <h3 className="mt-1 text-lg font-bold text-[#202321]">
                    {property.listedBy.name}
                  </h3>
                  {property.listedBy.agency && (
                    <p className="text-xs font-medium text-[#5A5F5B]">
                      {property.listedBy.agency}
                    </p>
                  )}
                </div>
                {property.listedBy.verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8EFEA] px-2.5 py-1 text-[11px] font-semibold text-[#315C49]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-2 border-y border-[#F0ECE3] py-4 text-xs text-[#5A5F5B]">
                <p className="flex items-center gap-2 text-[#202321]">
                  <Phone className="h-3.5 w-3.5 text-[#315C49]" />
                  {property.listedBy.phone}
                </p>
                <p className="flex items-center gap-2 text-[#202321]">
                  <Mail className="h-3.5 w-3.5 text-[#315C49]" />
                  {property.listedBy.email}
                </p>
                <p className="text-[11px] text-[#5A5F5B]">{property.listedBy.responseTime}</p>
              </div>

              <button
                type="button"
                onClick={() => setVisitModalOpen(true)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#315C49] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#264839]"
              >
                <Calendar className="h-4 w-4" />
                Schedule a Private Visit
              </button>
            </div>

            {/* Buyer Property Inquiry Form */}
            <div id="property-inquiry-section">
              <PropertyInquiryForm
                property={property}
                onReturnToProperty={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          </div>
        </aside>
      </div>

      {/* Similar Properties */}
      <section className="mt-16 border-t border-[#E5E0D5] pt-14">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
              Curated Recommendations
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#202321]">Similar Properties</h2>
          </div>
          <Link to="/search" className="text-sm font-semibold text-[#315C49] hover:underline">
            Explore More →
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {similarQuery.isLoading
            ? Array.from({ length: 3 }).map((_, idx) => <PropertyCardSkeleton key={idx} />)
            : similarQuery.data?.map((sim) => <PropertyCard key={sim.id} property={sim} />)}
        </div>
      </section>

      {/* Lightbox Modal */}
      {lightboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute right-6 top-6 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
            aria-label="Close gallery"
          >
            <X className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePhoto((p) => (p - 1 + property.images.length) % property.images.length)
            }
            className="mr-3 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
            aria-label="Previous photo"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <div className="max-h-[82vh] max-w-4xl overflow-hidden rounded-2xl">
            <SafeImage
              src={property.images[activePhoto]}
              alt={`${property.title} full view`}
              className="max-h-[82vh] w-full object-contain"
            />
          </div>

          <button
            type="button"
            onClick={() => setActivePhoto((p) => (p + 1) % property.images.length)}
            className="ml-3 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
            aria-label="Next photo"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Quick Inquiry Modal */}
      {inquiryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative my-8 w-full max-w-lg">
            <button
              type="button"
              onClick={() => setInquiryModalOpen(false)}
              className="absolute right-4 top-4 z-10 rounded-full bg-white p-1.5 text-[#5A5F5B] shadow-sm hover:bg-[#F8F7F4]"
              aria-label="Close inquiry modal"
            >
              <X className="h-4 w-4" />
            </button>
            <PropertyInquiryForm
              property={property}
              onReturnToProperty={() => setInquiryModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Schedule Visit Modal */}
      {visitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#E5E0D5] bg-white p-6 sm:p-8 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold tracking-wider text-[#315C49] uppercase">
                  Private Viewing
                </p>
                <h3 className="mt-1 text-xl font-bold text-[#202321]">Schedule a Visit</h3>
                <p className="mt-1 text-xs text-[#5A5F5B]">{property.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setVisitModalOpen(false)}
                className="rounded-full p-1.5 text-[#5A5F5B] hover:bg-[#F8F7F4]"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleVisitSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label className="block text-xs font-semibold text-[#202321]">
                  Tour Format
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2.5">
                  {(['In-Person Tour', 'Live Video Walkthrough'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setVisitType(type)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                        visitType === type
                          ? 'border-[#315C49] bg-[#E8EFEA] text-[#315C49]'
                          : 'border-[#E5E0D5] bg-[#F8F7F4] text-[#202321]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#202321]">
                    Visitor Name
                  </label>
                  <input
                    type="text"
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="Your full name"
                    className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                  />
                  {visitErrors.visitorName && (
                    <p className="mt-1 text-xs text-red-600">{visitErrors.visitorName}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202321]">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={visitorPhone}
                    onChange={(e) => setVisitorPhone(e.target.value)}
                    placeholder="+91 98201 44510"
                    className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                  />
                  {visitErrors.visitorPhone && (
                    <p className="mt-1 text-xs text-red-600">{visitErrors.visitorPhone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#202321]">
                    Preferred Date
                  </label>
                  <input
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                  />
                  {visitErrors.preferredDate && (
                    <p className="mt-1 text-xs text-red-600">{visitErrors.preferredDate}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202321]">
                    Time Window
                  </label>
                  <select
                    value={preferredSlot}
                    onChange={(e) =>
                      setPreferredSlot(e.target.value as VisitRequest['preferredSlot'])
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                  >
                    <option value="Morning (10 AM - 12 PM)">Morning (10 AM - 12 PM)</option>
                    <option value="Afternoon (2 PM - 4 PM)">Afternoon (2 PM - 4 PM)</option>
                    <option value="Evening (4:30 PM - 6:30 PM)">Evening (4:30 PM - 6:30 PM)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setVisitModalOpen(false)}
                  className="rounded-full border border-[#E5E0D5] px-5 py-2.5 text-sm font-semibold text-[#202321]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={visitMutation.isPending}
                  className="rounded-full bg-[#315C49] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
                >
                  {visitMutation.isPending ? 'Confirming...' : 'Confirm Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
