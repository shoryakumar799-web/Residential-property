import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Inbox,
  LayoutDashboard,
  ShieldCheck,
} from 'lucide-react';
import { DashboardNavItem, DashboardShell } from '../../components/DashboardShell';
import { LeadManagementWorkspace } from '../../components/leads/LeadManagementWorkspace';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  IS_FIXTURE_MODE,
  fetchLeadStats,
  fetchProperties,
  fetchVisits,
  updatePropertyModeration,
} from '../../services/apiClient';
import { ListingStatus, VerificationStatus } from '../../types';
import { formatINR } from '../../utils/format';

export const AdminDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('leads');
  const { user } = useAuth();
  const { pushToast } = useMarketplace();
  const queryClient = useQueryClient();

  const propertiesQuery = useQuery({
    queryKey: ['admin-properties'],
    queryFn: () => fetchProperties({ pageSize: 100, page: 1 }, { includeNonActive: true }),
  });

  const leadStatsQuery = useQuery({
    queryKey: ['lead-stats', 'admin', user?.id],
    queryFn: fetchLeadStats,
    enabled: user?.role === 'admin',
  });

  const visitsQuery = useQuery({
    queryKey: ['visits'],
    queryFn: fetchVisits,
    enabled: user?.role === 'admin',
  });

  const moderationMutation = useMutation({
    mutationFn: ({
      propertyId,
      patch,
    }: {
      propertyId: string;
      patch: { verification?: VerificationStatus; status?: ListingStatus };
    }) => updatePropertyModeration(propertyId, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-properties'] });
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      queryClient.invalidateQueries({ queryKey: ['search-properties'] });
      pushToast({ title: 'Listing Moderation Updated', tone: 'success' });
    },
  });

  const allListings = propertiesQuery.data?.items || [];
  const pendingVerification = allListings.filter((p) => p.verification === 'Pending Review');
  const totalInquiries = leadStatsQuery.data?.totalInquiries ?? 0;
  const visits = visitsQuery.data || [];

  const navItems: DashboardNavItem[] = [
    { id: 'leads', label: 'Lead Management', badge: totalInquiries, icon: Inbox },
    { id: 'overview', label: 'Platform Overview', icon: LayoutDashboard },
    { id: 'moderation', label: 'Listing Moderation', badge: allListings.length, icon: ClipboardCheck },
    {
      id: 'verification',
      label: 'RERA & Title Queue',
      badge: pendingVerification.length,
      icon: FileCheck2,
    },
    { id: 'activity', label: 'Scheduled Tours', badge: visits.length, icon: Activity },
  ];

  return (
    <DashboardShell
      requiredRole="admin"
      portalTitle="STAYNEST Admin & Lead Control"
      portalSubtitle="Assign leads, track team conversions, export authorized inquiries, and oversee RERA compliance."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'leads' && user && (
        <LeadManagementWorkspace
          role="admin"
          currentUserId={user.id}
          showEmployeeStats
        />
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Total Inventory</p>
              <p className="mt-2 text-3xl font-extrabold text-[#202321]">{allListings.length}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Pending Audits</p>
              <p className="mt-2 text-3xl font-extrabold text-amber-700">
                {pendingVerification.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Total Inquiries</p>
              <p className="mt-2 text-3xl font-extrabold text-[#315C49]">{totalInquiries}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
              <p className="text-xs font-semibold text-[#5A5F5B]">Scheduled Visits</p>
              <p className="mt-2 text-3xl font-extrabold text-[#202321]">{visits.length}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
            <h2 className="text-base font-bold text-[#202321]">Data Source Mode</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5A5F5B]">
              Current environment:{' '}
              <strong className="text-[#315C49]">
                {IS_FIXTURE_MODE
                  ? 'Isolated Frontend Fixture Mode (sample listings with localStorage persistence)'
                  : 'Connected Live API & SQLite Lead Engine'}
              </strong>
              .
            </p>
          </div>
        </div>
      )}

      {activeTab === 'moderation' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">All Marketplace Listings</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E0D5] text-[#5A5F5B] uppercase">
                  <th className="py-3 pr-4">Residence</th>
                  <th className="py-3 pr-4">City</th>
                  <th className="py-3 pr-4">Price</th>
                  <th className="py-3 pr-4">Verification</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE3]">
                {allListings.map((prop) => (
                  <tr key={prop.id}>
                    <td className="py-3 pr-4 font-semibold text-[#202321]">
                      <Link to={`/properties/${prop.id}`} className="hover:text-[#315C49]">
                        {prop.title}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-[#5A5F5B]">{prop.city}</td>
                    <td className="py-3 pr-4 font-bold">{formatINR(prop.priceInr)}</td>
                    <td className="py-3 pr-4">
                      <select
                        value={prop.verification}
                        onChange={(e) =>
                          moderationMutation.mutate({
                            propertyId: prop.id,
                            patch: { verification: e.target.value as VerificationStatus },
                          })
                        }
                        className="rounded-lg border border-[#E5E0D5] bg-[#F8F7F4] px-2 py-1 text-xs font-medium"
                      >
                        <option value="RERA & Title Verified">RERA & Title Verified</option>
                        <option value="Document Verified">Document Verified</option>
                        <option value="Pending Review">Pending Review</option>
                      </select>
                    </td>
                    <td className="py-3">
                      <select
                        value={prop.status}
                        onChange={(e) =>
                          moderationMutation.mutate({
                            propertyId: prop.id,
                            patch: { status: e.target.value as ListingStatus },
                          })
                        }
                        className="rounded-lg border border-[#E5E0D5] bg-[#F8F7F4] px-2 py-1 text-xs font-medium"
                      >
                        <option value="Active">Active</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Sold">Sold</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'verification' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">RERA & Title Verification Queue</h2>
          {pendingVerification.length === 0 ? (
            <div className="mt-6 flex items-center gap-3 rounded-xl bg-[#E8EFEA] p-5 text-sm font-medium text-[#315C49]">
              <CheckCircle2 className="h-5 w-5" />
              All sample listings have completed compliance review.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {pendingVerification.map((prop) => (
                <div
                  key={prop.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-bold text-[#202321]">{prop.title}</p>
                    <p className="text-xs text-[#5A5F5B]">
                      {prop.locality}, {prop.city} • Listed by {prop.listedBy.name}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        moderationMutation.mutate({
                          propertyId: prop.id,
                          patch: { verification: 'RERA & Title Verified' },
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#315C49] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve RERA & Title
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'activity' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h3 className="text-base font-bold text-[#202321]">Scheduled Property Tours</h3>
          <div className="mt-4 space-y-3">
            {visits.map((v) => (
              <div key={v.id} className="rounded-xl bg-[#F8F7F4] p-3.5 text-xs">
                <p className="font-bold text-[#202321]">{v.propertyTitle}</p>
                <p className="mt-1 text-[#5A5F5B]">
                  {v.visitorName} • {v.preferredDate} • {v.preferredSlot} • {v.status}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardShell>
  );
};
