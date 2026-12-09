import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import {
  archiveLead,
  assignLead,
  claimLead,
  deleteLead,
  exportLeadsCsv,
  fetchEmployees,
  fetchLeadStats,
  fetchLeads,
  fetchProperties,
  updateLeadStatus,
} from '../../services/apiClient';
import { useMarketplace } from '../../context/MarketplaceContext';
import { InquiryType, LeadFilters, LeadStatus } from '../../types';
import { EmployeeStatsPanel } from './EmployeeStatsPanel';
import { LeadDetailsDrawer } from './LeadDetailsDrawer';
import { LeadKpiCards } from './LeadKpiCards';
import { LeadTable } from './LeadTable';
import { INQUIRY_TYPES, LEAD_STATUSES } from './leadConstants';

interface LeadManagementWorkspaceProps {
  role: 'admin' | 'employee';
  currentUserId: string;
  showEmployeeStats?: boolean;
}

export const LeadManagementWorkspace: React.FC<LeadManagementWorkspaceProps> = ({
  role,
  currentUserId,
  showEmployeeStats = role === 'admin',
}) => {
  const queryClient = useQueryClient();
  const { pushToast } = useMarketplace();

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState<LeadFilters>({
    search: '',
    status: 'all',
    inquiryType: 'all',
    propertyId: 'all',
    assignedEmployeeId: 'all',
    dateFrom: '',
    dateTo: '',
    includeArchived: false,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    pageSize: 8,
  });
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [mutatingLeadId, setMutatingLeadId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((prev) =>
        prev.search === searchInput ? prev : { ...prev, search: searchInput, page: 1 }
      );
    }, 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  const statsQuery = useQuery({
    queryKey: ['lead-stats', role, currentUserId],
    queryFn: fetchLeadStats,
  });

  const leadsQuery = useQuery({
    queryKey: ['leads', role, currentUserId, filters],
    queryFn: () => fetchLeads(filters),
  });

  const propertiesQuery = useQuery({
    queryKey: ['properties-filter-list'],
    queryFn: () => fetchProperties({ pageSize: 100, page: 1 }, { includeNonActive: true }),
  });

  const employeesQuery = useQuery({
    queryKey: ['employees-list'],
    queryFn: fetchEmployees,
    enabled: role === 'admin',
  });

  const invalidateLeads = () => {
    queryClient.invalidateQueries({ queryKey: ['leads'] });
    queryClient.invalidateQueries({ queryKey: ['lead-stats'] });
    if (selectedLeadId) {
      queryClient.invalidateQueries({ queryKey: ['lead-detail', selectedLeadId] });
    }
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) => {
      setMutatingLeadId(id);
      return updateLeadStatus(id, status);
    },
    onSuccess: (updated) => {
      invalidateLeads();
      pushToast({
        title: 'Lead Status Updated',
        description: `${updated.buyerName} marked as ${updated.leadStatus}.`,
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Update Failed', description: err.message, tone: 'error' });
    },
    onSettled: () => setMutatingLeadId(null),
  });

  const claimMutation = useMutation({
    mutationFn: (id: string) => {
      setMutatingLeadId(id);
      return claimLead(id);
    },
    onSuccess: (updated) => {
      invalidateLeads();
      pushToast({
        title: 'Lead Claimed',
        description: `${updated.buyerName} (${updated.referenceId}) is now assigned to you.`,
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Could Not Claim Lead', description: err.message, tone: 'error' });
    },
    onSettled: () => setMutatingLeadId(null),
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, employeeId }: { id: string; employeeId: string | null }) => {
      setMutatingLeadId(id);
      return assignLead(id, employeeId);
    },
    onSuccess: (updated) => {
      invalidateLeads();
      pushToast({
        title: 'Lead Assignment Saved',
        description: updated.assignedEmployeeName
          ? `Assigned to ${updated.assignedEmployeeName}.`
          : 'Returned to Unassigned Pool.',
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Assignment Failed', description: err.message, tone: 'error' });
    },
    onSettled: () => setMutatingLeadId(null),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => {
      setMutatingLeadId(id);
      return archiveLead(id, archived);
    },
    onSuccess: (updated) => {
      invalidateLeads();
      pushToast({
        title: updated.archivedAt ? 'Lead Archived' : 'Lead Restored',
        description: updated.referenceId,
        tone: 'info',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Archive Failed', description: err.message, tone: 'error' });
    },
    onSettled: () => setMutatingLeadId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => {
      setMutatingLeadId(id);
      return deleteLead(id);
    },
    onSuccess: () => {
      invalidateLeads();
      pushToast({ title: 'Spam Inquiry Deleted', tone: 'info' });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Delete Failed', description: err.message, tone: 'error' });
    },
    onSettled: () => setMutatingLeadId(null),
  });

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      await exportLeadsCsv(filters);
      pushToast({ title: 'CSV Export Ready', description: 'Authorized leads downloaded.', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Export Failed',
        description: (err as Error).message,
        tone: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setFilters({
      search: '',
      status: 'all',
      inquiryType: 'all',
      propertyId: 'all',
      assignedEmployeeId: 'all',
      dateFrom: '',
      dateTo: '',
      includeArchived: false,
      sortBy: 'createdAt',
      sortOrder: 'desc',
      page: 1,
      pageSize: 8,
    });
  };

  const employees = employeesQuery.data || [];
  const properties = propertiesQuery.data?.items || [];

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <LeadKpiCards stats={statsQuery.data} isLoading={statsQuery.isLoading} role={role} />

      {/* Admin Employee-wise Lead Statistics */}
      {role === 'admin' && showEmployeeStats && (
        <EmployeeStatsPanel
          employeeStats={statsQuery.data?.employeeStats}
          isLoading={statsQuery.isLoading}
        />
      )}

      {/* Search & Multi-Facet Filter Bar */}
      <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5 space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#315C49]" />
            <h2 className="text-base font-bold text-[#202321]">
              {role === 'admin' ? 'All Property Inquiries' : 'Assigned & Unassigned Lead Queue'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-1.5 text-xs font-semibold text-[#202321] hover:border-[#315C49]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            {role === 'admin' && (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#315C49] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Exporting...' : 'Export CSV'}
              </button>
            )}
          </div>
        </div>

        {/* Search + Dropdown Filters */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A5F5B]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search buyer name, phone, email, property, or ref ID..."
              aria-label="Search inquiries"
              className="w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] py-2 pl-10 pr-3.5 text-xs text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by lead status"
            value={filters.status || 'all'}
            onChange={(e) =>
              setFilters((p) => ({
                ...p,
                status: e.target.value as LeadStatus | 'all',
                page: 1,
              }))
            }
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by inquiry type"
            value={filters.inquiryType || 'all'}
            onChange={(e) =>
              setFilters((p) => ({
                ...p,
                inquiryType: e.target.value as InquiryType | 'all',
                page: 1,
              }))
            }
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="all">All Inquiry Types</option>
            {INQUIRY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by property"
            value={filters.propertyId || 'all'}
            onChange={(e) =>
              setFilters((p) => ({ ...p, propertyId: e.target.value, page: 1 }))
            }
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            <option value="all">All Properties</option>
            {properties.map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assigned employee"
            value={filters.assignedEmployeeId || 'all'}
            onChange={(e) =>
              setFilters((p) => ({ ...p, assignedEmployeeId: e.target.value, page: 1 }))
            }
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
          >
            {role === 'admin' ? (
              <>
                <option value="all">All Assignees</option>
                <option value="unassigned">Unassigned Pool</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </>
            ) : (
              <>
                <option value="all">My Leads & Unassigned Pool</option>
                <option value="me">Assigned to Me</option>
                <option value="unassigned">Unassigned Pool</option>
              </>
            )}
          </select>

          <input
            type="date"
            aria-label="Submission date from"
            value={filters.dateFrom || ''}
            onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value, page: 1 }))}
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs text-[#202321] focus:border-[#315C49] focus:outline-none"
          />

          <input
            type="date"
            aria-label="Submission date to"
            value={filters.dateTo || ''}
            onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value, page: 1 }))}
            className="rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs text-[#202321] focus:border-[#315C49] focus:outline-none"
          />
        </div>

        {/* Sort & Archive Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0ECE3] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#5A5F5B]">Sort by:</span>
            <select
              aria-label="Sort leads by"
              value={`${filters.sortBy || 'createdAt'}:${filters.sortOrder || 'desc'}`}
              onChange={(e) => {
                const [sortBy, sortOrder] = e.target.value.split(':') as [
                  LeadFilters['sortBy'],
                  LeadFilters['sortOrder'],
                ];
                setFilters((p) => ({ ...p, sortBy, sortOrder, page: 1 }));
              }}
              className="rounded-lg border border-[#E5E0D5] bg-[#F8F7F4] px-2.5 py-1.5 text-xs font-semibold text-[#202321]"
            >
              <option value="createdAt:desc">Newest Submissions</option>
              <option value="createdAt:asc">Oldest Submissions</option>
              <option value="listedPrice:desc">Highest Property Price</option>
              <option value="listedPrice:asc">Lowest Property Price</option>
              <option value="buyerName:asc">Buyer Name (A–Z)</option>
              <option value="leadStatus:asc">Lead Status</option>
            </select>
          </div>

          {role === 'admin' && (
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#5A5F5B]">
              <input
                type="checkbox"
                checked={Boolean(filters.includeArchived)}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, includeArchived: e.target.checked, page: 1 }))
                }
                className="accent-[#315C49]"
              />
              Include Archived Leads
            </label>
          )}
        </div>
      </div>

      {/* Lead Table / Mobile Cards */}
      <LeadTable
        data={leadsQuery.data}
        isLoading={leadsQuery.isLoading}
        isError={leadsQuery.isError}
        errorMessage={(leadsQuery.error as Error)?.message}
        onRetry={() => leadsQuery.refetch()}
        role={role}
        currentUserId={currentUserId}
        employees={employees}
        onSelectLead={(id) => setSelectedLeadId(id)}
        onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
        onClaimLead={(id) => claimMutation.mutate(id)}
        onAssignLead={(id, employeeId) => assignMutation.mutate({ id, employeeId })}
        onArchiveLead={(id, archived) => archiveMutation.mutate({ id, archived })}
        onDeleteLead={(id) => {
          if (window.confirm('Permanently delete this spam inquiry? This cannot be undone.')) {
            deleteMutation.mutate(id);
          }
        }}
        onPageChange={(page) => setFilters((p) => ({ ...p, page }))}
        mutatingLeadId={mutatingLeadId}
      />

      {/* Slide-over Lead Details Drawer */}
      <LeadDetailsDrawer
        leadId={selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
        role={role}
        currentUserId={currentUserId}
        employees={employees}
      />
    </div>
  );
};
