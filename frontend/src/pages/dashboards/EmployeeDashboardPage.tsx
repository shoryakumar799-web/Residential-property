import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Inbox, LayoutDashboard } from 'lucide-react';
import { DashboardNavItem, DashboardShell } from '../../components/DashboardShell';
import { LeadManagementWorkspace } from '../../components/leads/LeadManagementWorkspace';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { fetchLeadStats, fetchVisits, updateVisitStatus } from '../../services/apiClient';

export const EmployeeDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('leads');
  const { user } = useAuth();
  const { pushToast } = useMarketplace();
  const queryClient = useQueryClient();

  const statsQuery = useQuery({
    queryKey: ['lead-stats', 'employee', user?.id],
    queryFn: fetchLeadStats,
    enabled: user?.role === 'employee',
  });

  const visitsQuery = useQuery({
    queryKey: ['visits'],
    queryFn: fetchVisits,
    enabled: user?.role === 'employee',
  });

  const visitMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'Confirmed' | 'Completed' }) =>
      updateVisitStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      pushToast({ title: 'Site Visit Updated', tone: 'success' });
    },
  });

  const visits = visitsQuery.data || [];

  const navItems: DashboardNavItem[] = [
    {
      id: 'leads',
      label: 'My Leads & Pool',
      badge: statsQuery.data?.totalInquiries,
      icon: Inbox,
    },
    {
      id: 'visits',
      label: 'Site Visit Schedule',
      badge: visits.length,
      icon: Calendar,
    },
    {
      id: 'guidelines',
      label: 'Advisor Playbook',
      icon: LayoutDashboard,
    },
  ];

  return (
    <DashboardShell
      requiredRole="employee"
      portalTitle="STAYNEST Lead Advisor Desk"
      portalSubtitle={`${user?.agencyName || 'Internal Sales & Advisory'} • Manage assigned leads, claim unassigned inquiries, and log follow-up calls.`}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'leads' && user && (
        <LeadManagementWorkspace
          role="employee"
          currentUserId={user.id}
          showEmployeeStats={false}
        />
      )}

      {activeTab === 'visits' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
          <h2 className="text-lg font-bold text-[#202321]">Property Site Visit Schedule</h2>
          <p className="mt-1 text-xs text-[#5A5F5B]">
            Coordinate upcoming in-person and video walkthrough appointments.
          </p>
          <div className="mt-4 space-y-3">
            {visits.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5A5F5B]">
                No property visits currently scheduled.
              </p>
            ) : (
              visits.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <Link
                      to={`/properties/${v.propertyId}`}
                      className="text-sm font-bold text-[#202321] hover:text-[#315C49]"
                    >
                      {v.propertyTitle}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#5A5F5B]">
                      {v.visitorName} ({v.visitorPhone}) • {v.preferredDate} • {v.preferredSlot} •{' '}
                      {v.visitType}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#202321]">
                      {v.status}
                    </span>
                    {v.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => visitMutation.mutate({ id: v.id, status: 'Confirmed' })}
                        className="rounded-full bg-[#315C49] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm
                      </button>
                    )}
                    {v.status === 'Confirmed' && (
                      <button
                        type="button"
                        onClick={() => visitMutation.mutate({ id: v.id, status: 'Completed' })}
                        className="rounded-full border border-[#315C49] px-3.5 py-1.5 text-xs font-semibold text-[#315C49]"
                      >
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'guidelines' && (
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#202321]">Internal Lead Handling Protocol</h2>
          <ul className="space-y-2.5 text-xs leading-relaxed text-[#5A5F5B]">
            <li>
              <strong className="text-[#202321]">1. Unassigned Pool Claims:</strong> Claim open inquiries before changing lead status so ownership and SLA tracking remain accurate.
            </li>
            <li>
              <strong className="text-[#202321]">2. Call Summaries & Follow-ups:</strong> Log every buyer call or site visit debrief in the private Internal Comment Thread with a target follow-up date.
            </li>
            <li>
              <strong className="text-[#202321]">3. Data Privacy:</strong> Buyer phone numbers, financing preferences, and internal comments are restricted to authorized personnel.
            </li>
          </ul>
        </div>
      )}
    </DashboardShell>
  );
};
