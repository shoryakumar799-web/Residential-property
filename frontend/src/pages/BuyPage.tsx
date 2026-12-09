import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calculator, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { fetchProperties } from '../services/apiClient';
import { PropertyCategory } from '../types';
import { PropertyCard } from '../components/PropertyCard';
import { EmptyState, ErrorState, PropertyCardSkeleton } from '../components/StateViews';
import { formatINR } from '../utils/format';

const QUICK_COLLECTIONS: { label: string; category?: PropertyCategory; maxBudget?: number }[] = [
  { label: 'All Residences' },
  { label: 'Apartments', category: 'Apartment' },
  { label: 'Villas', category: 'Villa' },
  { label: 'Penthouses', category: 'Penthouse' },
  { label: 'Under ₹5 Cr', maxBudget: 50000000 },
  { label: 'Ultra-Luxury ₹10 Cr+', category: undefined },
];

export const BuyPage: React.FC = () => {
  const [selectedTab, setSelectedTab] = useState('All Residences');
  const [loanAmountCr, setLoanAmountCr] = useState(4.5);
  const [interestRate, setInterestRate] = useState(8.5);
  const [tenureYears, setTenureYears] = useState(20);

  const activeCollection = QUICK_COLLECTIONS.find((c) => c.label === selectedTab);

  const query = useQuery({
    queryKey: ['buy-properties', selectedTab],
    queryFn: () =>
      fetchProperties({
        category: activeCollection?.category,
        maxBudget: activeCollection?.maxBudget,
        minBudget: selectedTab === 'Ultra-Luxury ₹10 Cr+' ? 100000000 : undefined,
        pageSize: 12,
        page: 1,
      }),
  });

  const monthlyEmi = useMemo(() => {
    const principal = loanAmountCr * 10000000;
    const r = interestRate / 12 / 100;
    const n = tenureYears * 12;
    if (r === 0) return principal / n;
    return (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  }, [loanAmountCr, interestRate, tenureYears]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#E5E0D5] pb-10 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8EFEA] px-3 py-1 text-xs font-semibold text-[#315C49]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Buy Portfolio
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#202321] sm:text-4xl">
            Buy Residential Properties
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#5A5F5B] sm:text-base">
            Explore ready-to-move apartments, private courtyard villas, and heritage homes vetted for clear title and RERA compliance.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/search"
            className="inline-flex items-center gap-2 rounded-full bg-[#315C49] px-5 py-2.5 text-sm font-semibold text-[#F8F7F4] transition hover:bg-[#264839]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Advanced Filters
          </Link>
          <Link
            to="/map"
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-white px-5 py-2.5 text-sm font-semibold text-[#202321] transition hover:border-[#315C49]"
          >
            Map View
          </Link>
        </div>
      </div>

      {/* Quick Collection Pills */}
      <div className="mt-8 flex flex-wrap gap-2.5">
        {QUICK_COLLECTIONS.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setSelectedTab(tab.label)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
              selectedTab === tab.label
                ? 'bg-[#315C49] text-[#F8F7F4]'
                : 'border border-[#E5E0D5] bg-white text-[#202321] hover:border-[#315C49]/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Listings Grid */}
      <div className="mt-8">
        {query.isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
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
            title="No homes in this collection"
            description="Try switching to another residential collection or open the full search filter panel."
            actionLabel="View All Homes"
            onAction={() => setSelectedTab('All Residences')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {query.data?.items.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </div>

      {/* Home Loan EMI Planner Utility */}
      <section className="mt-16 rounded-3xl border border-[#E5E0D5] bg-white p-6 sm:p-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8EFEA] text-[#315C49]">
              <Calculator className="h-5 w-5" />
            </div>
            <h2 className="text-2xl font-bold text-[#202321]">
              Monthly EMI & Ownership Estimator
            </h2>
            <p className="text-sm leading-relaxed text-[#5A5F5B]">
              Estimate monthly mortgage payments in INR before booking private tours or submitting an offer.
            </p>
            <div className="pt-2">
              <p className="text-xs font-semibold tracking-wider text-[#5A5F5B] uppercase">
                Estimated Monthly EMI
              </p>
              <p className="mt-1 text-3xl font-extrabold text-[#315C49]">
                {formatINR(Math.round(monthlyEmi))} / month
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 lg:col-span-7">
            <div className="rounded-2xl bg-[#F8F7F4] p-4">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#5A5F5B]">Loan Principal</span>
                <span className="text-[#202321]">₹{loanAmountCr.toFixed(1)} Cr</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.5}
                value={loanAmountCr}
                onChange={(e) => setLoanAmountCr(Number(e.target.value))}
                className="mt-4 w-full accent-[#315C49]"
              />
            </div>

            <div className="rounded-2xl bg-[#F8F7F4] p-4">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#5A5F5B]">Interest Rate</span>
                <span className="text-[#202321]">{interestRate.toFixed(2)}% p.a.</span>
              </div>
              <input
                type="range"
                min={7.0}
                max={11.0}
                step={0.15}
                value={interestRate}
                onChange={(e) => setInterestRate(Number(e.target.value))}
                className="mt-4 w-full accent-[#315C49]"
              />
            </div>

            <div className="rounded-2xl bg-[#F8F7F4] p-4">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#5A5F5B]">Tenure</span>
                <span className="text-[#202321]">{tenureYears} Years</span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                step={1}
                value={tenureYears}
                onChange={(e) => setTenureYears(Number(e.target.value))}
                className="mt-4 w-full accent-[#315C49]"
              />
            </div>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <Link
            to="/search"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315C49] hover:underline"
          >
            Filter properties within your target budget
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
};
