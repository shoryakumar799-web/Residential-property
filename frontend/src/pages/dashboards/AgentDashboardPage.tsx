import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Briefcase,
  Calendar,
  LayoutDashboard,
  PlusCircle,
  Users,
} from 'lucide-react';
import { DashboardNavItem, DashboardShell } from '../../components/DashboardShell';
import { CreateListingForm } from '../../components/CreateListingForm';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  fetchInquiries,
  fetchProperties,
  fetchVisits,
  updateInquiryStatus,
  updateVisitStatus,
} from '../../services/apiClient';
import { formatINR } from '../../utils/format';

export const AgentDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const { user } = useAuth();
  const { pushToast } = useMarketplace();
  const queryClient = useQueryClient();

  const portfolioQuery = useQuery({
    queryKey: ['properties', 'agent'],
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

  const updateLead = useMutation({
    mutationFn: (id: string) => updateInquiryStatus(id, 'Responded'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inquiries'] });
      pushToast({ title: 'Lead Updated', tone: 'success' });
    },
  });

  const completeVisit = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'Confirmed' | 'Completed' }) =>
      updateVisitStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      pushToast({ title: 'Viewing Schedule Updated', tone: 'success' });
    },
  });

  const agentPortfolio = (portfolioQuery.data?.items || []).filter(
    (p) => p.listedBy.role === 'Partner Agent'
  );
  const totalPortfolioValue = agentPortfolio.reduce((sum, p) => sum + p.priceInr, 0);
  const leads = inquiriesQuery.data || [];
  const visits = visitsQuery.data || [];

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Advisory Overview', icon: LayoutDashboard },
    { id: 'portfolio', label: 'Client Portfolio', badge: agentPortfolio.length, icon: Briefcase },
    { id: 'add-client', label: 'Add Client Listing', icon: PlusCircle },
    { id: 'leads', label: 'Lead Pipeline', badge: leads.length, icon: Users },
    { id: 'calendar', label: 'Viewing Calendar', badge: visits.length, icon: Calendar },
  ];

  return (
    <DashboardShell
      requiredRole="agent"
      portalTitle="Partner Agent Studio"
      portalSubtitle={`${user?.agencyName || 'Certified Advisory'} • RERA License: ${
        user?.reraLicense || 'A51900018422'
      }`}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Managed Portfolio</p>
              <p className="mt-2 text-2xl font-extrabold text-[#315C49]">
                {formatINR(totalPortfolioValue)}
              </p>
              <p className="mt-1 text-xs text-[#5A5F5B]">
                Across {agentPortfolio.length} active mandates
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Qualified Leads</p>
              <p className="mt-2 text-2xl font-extrabold text-[#202321]">{leads.length}</p>
              <p className="mt-1 text-xs text-[#5A5F5B]">Active buyer conversations</p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">RERA Credential</p>
              <p className="mt-2 flex items-center gap-1.5 text-lg font-bold text-[#315C49]">
                <Award className="h-5 w-5" />
                Verified
              </p>
              <p className="mt-1 text-xs text-[#5A5F5B]">{user?.reraLicense || 'A51900018422'}</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'portfolio' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Client Inventory</h2>
          <div className="mt-4 space-y-3">
            {agentPortfolio.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-[11px] font-bold text-[#315C49] uppercase">
                    {item.category} • {item.verification}
                  </p>
                  <Link
                    to={`/properties/${item.id}`}
                    className="mt-0.5 block text-sm font-bold text-[#202321] hover:text-[#315C49]"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-[#5A5F5B]">
                    {item.locality}, {item.city} • Rep: {item.listedBy.name}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-base font-extrabold text-[#202321]">
                    {formatINR(item.priceInr)}
                  </p>
                  <span className="text-xs font-medium text-[#5A5F5B]">{item.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'add-client' && (
        <CreateListingForm
          listedRole="Partner Agent"
          onCreated={() => setActiveTab('portfolio')}
        />
      )}

      {activeTab === 'leads' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Client Lead Pipeline</h2>
          <div className="mt-4 space-y-3">
            {leads.map((lead) => (
              <div
                key={lead.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold text-[#202321]">
                    {lead.buyerName} — {lead.propertyTitle}
                  </p>
                  <p className="mt-1 text-xs text-[#5A5F5B]">{lead.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">
                    {lead.status}
                  </span>
                  {lead.status === 'New' && (
                    <button
                      type="button"
                      onClick={() => updateLead.mutate(lead.id)}
                      className="rounded-full bg-[#315C49] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Respond
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Viewing Calendar</h2>
          <div className="mt-4 space-y-3">
            {visits.map((v) => (
              <div
                key={v.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold text-[#202321]">{v.propertyTitle}</p>
                  <p className="text-xs text-[#5A5F5B]">
                    {v.preferredDate} • {v.preferredSlot} • {v.visitorName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">
                    {v.status}
                  </span>
                  {v.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => completeVisit.mutate({ id: v.id, status: 'Confirmed' })}
                      className="rounded-full bg-[#315C49] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Confirm
                    </button>
                  )}
                  {v.status === 'Confirmed' && (
                    <button
                      type="button"
                      onClick={() => completeVisit.mutate({ id: v.id, status: 'Completed' })}
                      className="rounded-full border border-[#315C49] px-3 py-1.5 text-xs font-semibold text-[#315C49]"
                    >
                      Mark Completed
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
