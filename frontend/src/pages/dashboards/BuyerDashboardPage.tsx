import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Compass,
  Heart,
  LayoutDashboard,
  MessageSquare,
  Sliders,
} from 'lucide-react';
import { DashboardNavItem, DashboardShell } from '../../components/DashboardShell';
import { PropertyCard } from '../../components/PropertyCard';
import { EmptyState, PropertyCardSkeleton } from '../../components/StateViews';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  fetchInquiries,
  fetchProperties,
  fetchVisits,
  updateVisitStatus,
} from '../../services/apiClient';

export const BuyerDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [preferredCity, setPreferredCity] = useState('Mumbai');
  const [targetBudget, setTargetBudget] = useState('₹5 Cr – ₹12 Cr');
  const [savedPrefs, setSavedPrefs] = useState(false);

  const { favorites, pushToast } = useMarketplace();
  const queryClient = useQueryClient();

  const propertiesQuery = useQuery({
    queryKey: ['properties', 'buyer-shortlist'],
    queryFn: () => fetchProperties({ pageSize: 50, page: 1 }),
  });

  const visitsQuery = useQuery({
    queryKey: ['visits'],
    queryFn: fetchVisits,
  });

  const inquiriesQuery = useQuery({
    queryKey: ['inquiries'],
    queryFn: fetchInquiries,
  });

  const cancelVisitMutation = useMutation({
    mutationFn: (id: string) => updateVisitStatus(id, 'Cancelled'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      pushToast({ title: 'Visit Cancelled', tone: 'info' });
    },
  });

  const shortlistedProperties = (propertiesQuery.data?.items || []).filter((p) =>
    favorites.includes(p.id)
  );
  const visits = visitsQuery.data || [];
  const inquiries = inquiriesQuery.data || [];

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'shortlist', label: 'Saved Shortlist', badge: shortlistedProperties.length, icon: Heart },
    { id: 'visits', label: 'Scheduled Visits', badge: visits.length, icon: Calendar },
    { id: 'inquiries', label: 'My Inquiries', badge: inquiries.length, icon: MessageSquare },
    { id: 'preferences', label: 'Buyer Preferences', icon: Sliders },
  ];

  return (
    <DashboardShell
      requiredRole="buyer"
      portalTitle="Buyer Sanctuary"
      portalSubtitle="Track your shortlisted residences, scheduled property tours, and owner inquiries."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Shortlisted Homes</p>
              <p className="mt-2 text-3xl font-extrabold text-[#315C49]">
                {shortlistedProperties.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Scheduled Tours</p>
              <p className="mt-2 text-3xl font-extrabold text-[#202321]">{visits.length}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Active Inquiries</p>
              <p className="mt-2 text-3xl font-extrabold text-[#202321]">{inquiries.length}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#202321]">Recent Shortlist</h2>
              <button
                type="button"
                onClick={() => setActiveTab('shortlist')}
                className="text-xs font-semibold text-[#315C49] hover:underline"
              >
                View all →
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
              {propertiesQuery.isLoading ? (
                <>
                  <PropertyCardSkeleton />
                  <PropertyCardSkeleton />
                </>
              ) : shortlistedProperties.length === 0 ? (
                <div className="md:col-span-2">
                  <EmptyState
                    title="Your shortlist is empty"
                    description="Tap the heart icon on any residence while browsing to save it here."
                    actionLabel="Discover Residences"
                    onAction={() => {}}
                  />
                </div>
              ) : (
                shortlistedProperties.slice(0, 2).map((p) => (
                  <PropertyCard key={p.id} property={p} compact />
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'shortlist' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#202321]">
              Saved Residences ({shortlistedProperties.length})
            </h2>
            <Link
              to="/search"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#315C49] px-4 py-2 text-xs font-semibold text-white"
            >
              <Compass className="h-3.5 w-3.5" />
              Browse More
            </Link>
          </div>
          {shortlistedProperties.length === 0 ? (
            <EmptyState
              title="No saved properties yet"
              description="Explore curated homes across India and save your favorites for easy comparison."
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {shortlistedProperties.map((p) => (
                <PropertyCard key={p.id} property={p} />
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'visits' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Scheduled Property Visits</h2>
          {visits.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No visits scheduled"
                description="Open any residence page and click 'Schedule Visit' to book an in-person or video tour."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {visits.map((visit) => (
                <div
                  key={visit.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <span className="text-[11px] font-bold text-[#315C49] uppercase">
                      {visit.visitType}
                    </span>
                    <Link
                      to={`/properties/${visit.propertyId}`}
                      className="mt-0.5 block text-sm font-bold text-[#202321] hover:text-[#315C49]"
                    >
                      {visit.propertyTitle}
                    </Link>
                    <p className="mt-1 text-xs text-[#5A5F5B]">
                      {visit.preferredDate} • {visit.preferredSlot} • {visit.locality}, {visit.city}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        visit.status === 'Confirmed'
                          ? 'bg-[#E8EFEA] text-[#315C49]'
                          : visit.status === 'Cancelled'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {visit.status}
                    </span>
                    {visit.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => cancelVisitMutation.mutate(visit.id)}
                        className="text-xs font-semibold text-red-700 hover:underline"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'inquiries' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Sent Property Inquiries</h2>
          <div className="mt-4 space-y-3">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/properties/${inq.propertyId}`}
                    className="text-sm font-bold text-[#202321] hover:text-[#315C49]"
                  >
                    {inq.propertyTitle}
                  </Link>
                  <span className="rounded-full bg-[#E8EFEA] px-2.5 py-0.5 text-[11px] font-semibold text-[#315C49]">
                    {inq.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#5A5F5B]">{inq.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'preferences' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Buyer Alert Preferences</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#202321]">Preferred City</label>
              <select
                value={preferredCity}
                onChange={(e) => setPreferredCity(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm"
              >
                {['Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202321]">Target Budget</label>
              <select
                value={targetBudget}
                onChange={(e) => setTargetBudget(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm"
              >
                <option>₹1 Cr – ₹5 Cr</option>
                <option>₹5 Cr – ₹12 Cr</option>
                <option>₹12 Cr+</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSavedPrefs(true);
              pushToast({ title: 'Buyer Preferences Updated', tone: 'success' });
            }}
            className="mt-5 rounded-full bg-[#315C49] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Save Preferences
          </button>
          {savedPrefs && (
            <p className="mt-2 text-xs font-medium text-[#315C49]">
              Weekly curated matches for {preferredCity} ({targetBudget}) enabled.
            </p>
          )}
        </div>
      )}
    </DashboardShell>
  );
};
