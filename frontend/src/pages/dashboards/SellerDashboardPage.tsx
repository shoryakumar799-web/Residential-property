import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  LayoutDashboard,
  MessageSquare,
  PlusCircle,
} from 'lucide-react';
import { DashboardNavItem, DashboardShell } from '../../components/DashboardShell';
import { CreateListingForm } from '../../components/CreateListingForm';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  fetchInquiries,
  fetchProperties,
  fetchVisits,
  updateInquiryStatus,
  updateVisitStatus,
} from '../../services/apiClient';
import { formatArea, formatINR } from '../../utils/format';

export const SellerDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const { pushToast } = useMarketplace();
  const queryClient = useQueryClient();

  const listingsQuery = useQuery({
    queryKey: ['properties', 'seller'],
    queryFn: () => fetchProperties({ pageSize: 50, page: 1 }, { includeNonActive: true }),
  });

  const inquiriesQuery = useQuery({
    queryKey: ['inquiries'],
    queryFn: fetchInquiries,
  });

  const visitsQuery = useQuery({
    queryKey: ['visits'],
    queryFn: fetchVisits,
  });

  const respondInquiryMutation = useMutation({
    mutationFn: (id: string) => updateInquiryStatus(id, 'Responded'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inquiries'] });
      pushToast({ title: 'Inquiry Marked Responded', tone: 'success' });
    },
  });

  const confirmVisitMutation = useMutation({
    mutationFn: (id: string) => updateVisitStatus(id, 'Confirmed'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      pushToast({ title: 'Viewing Slot Confirmed', tone: 'success' });
    },
  });

  const sellerListings = (listingsQuery.data?.items || []).filter(
    (p) => p.listedBy.role === 'Owner'
  );
  const inquiries = inquiriesQuery.data || [];
  const visits = visitsQuery.data || [];

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'listings', label: 'My Listings', badge: sellerListings.length, icon: Building2 },
    { id: 'create', label: 'List New Property', icon: PlusCircle },
    { id: 'inquiries', label: 'Buyer Inquiries', badge: inquiries.length, icon: MessageSquare },
    { id: 'visits', label: 'Tour Requests', badge: visits.length, icon: Calendar },
  ];

  return (
    <DashboardShell
      requiredRole="seller"
      portalTitle="Homeowner & Seller Desk"
      portalSubtitle="Publish verified residential listings, track buyer inquiries, and confirm private property tours."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Owner Listings</p>
              <p className="mt-2 text-3xl font-extrabold text-[#315C49]">
                {sellerListings.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Incoming Inquiries</p>
              <p className="mt-2 text-3xl font-extrabold text-[#202321]">{inquiries.length}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Tour Requests</p>
              <p className="mt-2 text-3xl font-extrabold text-[#202321]">{visits.length}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#202321]">Ready to list another home?</h2>
              <p className="mt-1 text-xs text-[#5A5F5B]">
                Submit architectural details and RERA ID directly from your seller workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="rounded-full bg-[#315C49] px-5 py-2.5 text-xs font-semibold text-white"
            >
              + List New Property
            </button>
          </div>
        </div>
      )}

      {activeTab === 'listings' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Your Published Residences</h2>
          <div className="mt-4 space-y-3">
            {sellerListings.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="text-[11px] font-bold text-[#315C49] uppercase">
                    {item.verification}
                  </span>
                  <Link
                    to={`/properties/${item.id}`}
                    className="mt-0.5 block text-sm font-bold text-[#202321] hover:text-[#315C49]"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-[#5A5F5B]">
                    {item.locality}, {item.city} • {formatArea(item.areaSqFt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-base font-extrabold text-[#202321]">
                    {formatINR(item.priceInr)}
                  </p>
                  <span className="inline-block rounded-full bg-[#E8EFEA] px-2.5 py-0.5 text-[11px] font-semibold text-[#315C49]">
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'create' && (
        <CreateListingForm listedRole="Owner" onCreated={() => setActiveTab('listings')} />
      )}

      {activeTab === 'inquiries' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Buyer Inquiries</h2>
          <div className="mt-4 space-y-3">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold text-[#202321]">
                    {inq.buyerName} • <span className="text-[#315C49]">{inq.propertyTitle}</span>
                  </p>
                  <p className="mt-1 text-xs text-[#5A5F5B]">{inq.message}</p>
                  <p className="mt-1 text-[11px] text-[#5A5F5B]">
                    {inq.buyerEmail} • {inq.buyerPhone}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#202321]">
                    {inq.status}
                  </span>
                  {inq.status === 'New' && (
                    <button
                      type="button"
                      onClick={() => respondInquiryMutation.mutate(inq.id)}
                      className="rounded-full bg-[#315C49] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Mark Responded
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'visits' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Tour Requests</h2>
          <div className="mt-4 space-y-3">
            {visits.map((v) => (
              <div
                key={v.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold text-[#202321]">{v.propertyTitle}</p>
                  <p className="text-xs text-[#5A5F5B]">
                    Visitor: {v.visitorName} ({v.visitorPhone}) • {v.preferredDate} •{' '}
                    {v.preferredSlot}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">
                    {v.status}
                  </span>
                  {v.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => confirmVisitMutation.mutate(v.id)}
                      className="rounded-full bg-[#315C49] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Confirm Slot
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardShell>
  );
};
