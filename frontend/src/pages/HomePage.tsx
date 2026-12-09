import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Building2,
  Compass,
  Home as HomeIcon,
  Landmark,
  Quote,
  ShieldCheck,
  Sparkles,
  Trees,
} from 'lucide-react';
import { fetchCities, fetchProperties } from '../services/apiClient';
import { FIXTURE_HERO_IMAGE, FIXTURE_TESTIMONIALS } from '../data/fixtures';
import { formatINR } from '../utils/format';
import { SearchBar } from '../components/SearchBar';
import { PropertyCard } from '../components/PropertyCard';
import { ErrorState, PropertyCardSkeleton, SafeImage } from '../components/StateViews';
import { PropertyCategory } from '../types';

const CATEGORY_CARDS: {
  name: PropertyCategory;
  subtitle: string;
  countLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    name: 'Apartment',
    subtitle: 'Low-density urban residences & park-facing floors',
    countLabel: '4 curated fixtures',
    icon: Building2,
  },
  {
    name: 'Villa',
    subtitle: 'Private plots with sunlit gardens & plunge pools',
    countLabel: '2 curated fixtures',
    icon: Trees,
  },
  {
    name: 'Penthouse',
    subtitle: 'Skyline duplexes & private terrace conservatories',
    countLabel: '2 curated fixtures',
    icon: Sparkles,
  },
  {
    name: 'Row House',
    subtitle: 'Multi-level townhomes in quiet green enclaves',
    countLabel: '1 curated fixture',
    icon: HomeIcon,
  },
  {
    name: 'Heritage Home',
    subtitle: 'Restored laterite & Indo-Portuguese courtyard estates',
    countLabel: '1 curated fixture',
    icon: Landmark,
  },
  {
    name: 'Studio',
    subtitle: 'High-ceiling executive lofts in walkable quarters',
    countLabel: '1 curated fixture',
    icon: Compass,
  },
];

const WHY_ITEMS = [
  {
    title: 'RERA & Title Pre-Verification',
    description:
      'Every listed residence undergoes a 14-point legal encumbrance, Sanad/Khata, and RERA compliance review before going live.',
    icon: ShieldCheck,
  },
  {
    title: 'Architectural Curation',
    description:
      'We prioritize natural light, cross-ventilation, proportions, and neighborhood walkability over speculative tower inventory.',
    icon: Award,
  },
  {
    title: 'Transparent INR Pricing',
    description:
      'Direct-from-owner and certified advisor listings with clear per-sq.ft. benchmarks and zero surprise brokerage markups.',
    icon: Landmark,
  },
  {
    title: 'Private Guided Tours',
    description:
      'Schedule quiet in-person walkthroughs or live video inspections directly with verified owners and partner specialists.',
    icon: Compass,
  },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();

  const featuredQuery = useQuery({
    queryKey: ['properties', 'featured'],
    queryFn: () => fetchProperties({ sortBy: 'featured', pageSize: 6, page: 1 }),
  });

  const citiesQuery = useQuery({
    queryKey: ['cities'],
    queryFn: fetchCities,
  });

  return (
    <div>
      {/* Full-Width Residential Hero Section */}
      <section className="relative overflow-hidden bg-[#1D2420]">
        <div className="absolute inset-0">
          <SafeImage
            src={FIXTURE_HERO_IMAGE}
            alt="Luxury Indian residential architecture at twilight"
            className="h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#161B18]/75 via-[#161B18]/50 to-[#F8F7F4]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-20 sm:px-6 sm:pt-28 lg:px-8 lg:pb-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#F8F7F4] uppercase backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-[#9CD3B8]" />
              India’s Curated Residential Marketplace
            </span>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-[#F8F7F4] sm:text-5xl lg:text-6xl leading-[1.08]">
              Architecture worth coming home to.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#E3E6E2] sm:text-lg">
              Discover RERA-verified apartments, courtyard villas, and skyline penthouses across Mumbai, Bengaluru, New Delhi, Goa, Hyderabad, and Pune.
            </p>
          </div>

          {/* Buy-Focused Property Search Interface */}
          <div className="mt-10">
            <SearchBar variant="hero" />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#202321]/80 sm:text-[#F8F7F4]/85">
            <span>Popular searches:</span>
            {['Worli Sea Face', 'Indiranagar', 'Vasant Vihar', 'Assagao Goa'].map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => navigate(`/search?locality=${encodeURIComponent(loc)}`)}
                className="underline decoration-dotted underline-offset-4 hover:text-[#315C49] sm:hover:text-white"
              >
                {loc}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Property Cards */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
              Curated Portfolio
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#202321] sm:text-4xl">
              Featured Residences
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#5A5F5B]">
              Handpicked sample fixtures demonstrating verified residential inventory across India’s premier neighborhoods.
            </p>
          </div>
          <Link
            to="/buy"
            className="inline-flex items-center gap-2 self-start rounded-full border border-[#315C49]/30 bg-white px-5 py-2.5 text-sm font-semibold text-[#315C49] transition hover:bg-[#315C49] hover:text-[#F8F7F4]"
          >
            Browse All Homes
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10">
          {featuredQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <PropertyCardSkeleton key={idx} />
              ))}
            </div>
          ) : featuredQuery.isError ? (
            <ErrorState
              message={(featuredQuery.error as Error).message}
              onRetry={() => featuredQuery.refetch()}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredQuery.data?.items.map((property) => (
                <PropertyCard key={property.id} property={property} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Popular Cities */}
      <section className="border-y border-[#E5E0D5] bg-[#EFECE5]/60 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
                Destinations
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#202321]">
                Popular Cities
              </h2>
            </div>
            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315C49] hover:underline"
            >
              Explore on Interactive Map
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {citiesQuery.isLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-56 rounded-2xl skeleton-shimmer" />
                ))
              : citiesQuery.data?.map((city) => (
                  <Link
                    key={city.name}
                    to={`/search?city=${encodeURIComponent(city.name)}`}
                    className="group relative flex h-60 flex-col justify-end overflow-hidden rounded-2xl bg-[#202321] p-6 transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <SafeImage
                      src={city.image}
                      alt={`${city.name} residential neighborhoods`}
                      className="absolute inset-0 h-full w-full object-cover opacity-75 transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#141715]/90 via-[#141715]/35 to-transparent" />
                    <div className="relative z-10 text-[#F8F7F4]">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold">{city.name}</h3>
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm">
                          {city.propertyCount} Listings
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#DFDFDA] line-clamp-1">{city.tagline}</p>
                      <p className="mt-2 text-xs font-semibold text-[#9CD3B8]">
                        From {formatINR(city.startingPriceInr)}
                      </p>
                    </div>
                  </Link>
                ))}
          </div>
        </div>
      </section>

      {/* Property Category Sections */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
            By Architectural Typology
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#202321]">
            Explore by Property Category
          </h2>
          <p className="mt-2 text-sm text-[#5A5F5B]">
            Filter directly into the residential format that fits how you live and entertain.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_CARDS.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={cat.name}
                to={`/search?category=${encodeURIComponent(cat.name)}`}
                className="group flex items-start gap-4 rounded-2xl border border-[#E5E0D5] bg-white p-6 transition hover:border-[#315C49]/50 hover:shadow-md"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E8EFEA] text-[#315C49] transition group-hover:bg-[#315C49] group-hover:text-white">
                  <Icon className="h-6 w-6" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-[#202321]">{cat.name}</h3>
                    <ArrowRight className="h-4 w-4 text-[#5A5F5B] transition-transform group-hover:translate-x-1 group-hover:text-[#315C49]" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A5F5B]">{cat.subtitle}</p>
                  <p className="mt-3 text-[11px] font-semibold tracking-wide text-[#315C49] uppercase">
                    {cat.countLabel}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Why STAYNEST Section */}
      <section className="border-y border-[#E5E0D5] bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
                Why STAYNEST
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#202321] sm:text-4xl">
                Built for clarity in a noisy property market.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#5A5F5B]">
                Buying a home shouldn’t require decoding duplicate listings or chasing unverified phone numbers. STAYNEST pairs architectural curation with upfront legal transparency.
              </p>
              <Link
                to="/about"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#315C49] hover:underline"
              >
                Read about our verification standards
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
              {WHY_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-[#E5E0D5] bg-[#F8F7F4] p-6"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#315C49] text-[#F8F7F4]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-[#202321]">{item.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#5A5F5B]">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Seller Call-to-Action */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-[#315C49] px-8 py-12 text-[#F8F7F4] sm:px-12 lg:py-16">
          <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.2em] text-[#A8D5BE] uppercase">
                For Homeowners & Boutique Developers
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                Representing an exceptional residence?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#E2ECE6] sm:text-base">
                List directly with STAYNEST for editorial photography, RERA document badging, and introductions exclusively to financially qualified buyers.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/register?role=seller"
                className="inline-flex items-center gap-2 rounded-full bg-[#F8F7F4] px-6 py-3.5 text-sm font-semibold text-[#202321] transition hover:bg-white"
              >
                List Your Property
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-white/30 px-6 py-3.5 text-sm font-semibold text-[#F8F7F4] transition hover:bg-white/10"
              >
                Speak with Advisory
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Testimonials */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-bold tracking-[0.2em] text-[#315C49] uppercase">
            Homeowner Stories
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#202321]">
            Trusted by discerning families across India
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {FIXTURE_TESTIMONIALS.map((t) => (
            <blockquote
              key={t.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E5E0D5] bg-white p-6"
            >
              <div>
                <Quote className="h-6 w-6 text-[#315C49]/40" />
                <p className="mt-4 text-sm leading-relaxed text-[#202321]">“{t.quote}”</p>
              </div>
              <footer className="mt-6 border-t border-[#F0ECE3] pt-4">
                <p className="text-sm font-semibold text-[#202321]">{t.author}</p>
                <p className="text-xs text-[#5A5F5B]">{t.location}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>
    </div>
  );
};
