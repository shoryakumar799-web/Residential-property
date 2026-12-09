import React from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Hand,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import {
  EmployeeSummary,
  LeadInquiry,
  LeadStatus,
  PaginatedLeads,
} from '../../types';
import { formatDate, formatDateTime, formatINR } from '../../utils/format';
import { EmptyState, ErrorState } from '../StateViews';
import { LEAD_STATUSES, STATUS_BADGE_CLASSES } from './leadConstants';

interface LeadTableProps {
  data?: PaginatedLeads;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  role: 'admin' | 'employee';
  currentUserId: string;
  employees: EmployeeSummary[];
  onSelectLead: (leadId: string) => void;
  onStatusChange: (leadId: string, status: LeadStatus) => void;
  onClaimLead: (leadId: string) => void;
  onAssignLead: (leadId: string, employeeId: string | null) => void;
  onArchiveLead: (leadId: string, archived: boolean) => void;
  onDeleteLead: (leadId: string) => void;
  onPageChange: (page: number) => void;
  mutatingLeadId?: string | null;
}

export const LeadTable: React.FC<LeadTableProps> = ({
  data,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  role,
  currentUserId,
  employees,
  onSelectLead,
  onStatusChange,
  onClaimLead,
  onAssignLead,
  onArchiveLead,
  onDeleteLead,
  onPageChange,
  mutatingLeadId,
}) => {
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5 space-y-3">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-14 w-full rounded-xl skeleton-shimmer" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load inquiries"
        message={errorMessage || 'An unexpected error occurred while fetching leads.'}
        onRetry={onRetry}
      />
    );
  }

  const leads = data?.items || [];
  if (leads.length === 0) {
    return (
      <EmptyState
        title="No inquiries found"
        description="No buyer inquiries match your active search or filter criteria."
      />
    );
  }

  const canEmployeeEditStatus = (lead: LeadInquiry) =>
    role === 'admin' || lead.assignedEmployeeId === currentUserId;

  return (
    <div className="space-y-4">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-hidden rounded-2xl border border-[#E5E0D5] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E0D5] bg-[#F8F7F4] text-[11px] font-bold tracking-wider text-[#5A5F5B] uppercase">
                <th className="px-4 py-3.5">Submission Date</th>
                <th className="px-4 py-3.5">Buyer Name</th>
                <th className="px-4 py-3.5">Phone / Email</th>
                <th className="px-4 py-3.5">Property Interested In</th>
                <th className="px-4 py-3.5">Listed Price</th>
                <th className="px-4 py-3.5">Inquiry Type</th>
                <th className="px-4 py-3.5">Assigned Employee</th>
                <th className="px-4 py-3.5">Lead Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE3]">
              {leads.map((lead) => {
                const isMutating = mutatingLeadId === lead.id;
                const isUnassigned = !lead.assignedEmployeeId;
                const canChangeStatus = canEmployeeEditStatus(lead);
                return (
                  <tr
                    key={lead.id}
                    className={`transition hover:bg-[#F8F7F4]/70 ${
                      lead.archivedAt ? 'opacity-65 bg-stone-50' : ''
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#5A5F5B]">
                      <div className="font-semibold text-[#202321]">
                        {formatDate(lead.createdAt)}
                      </div>
                      <div className="text-[10px]">{lead.referenceId}</div>
                    </td>

                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => onSelectLead(lead.id)}
                        className="text-left font-bold text-[#202321] hover:text-[#315C49]"
                      >
                        {lead.buyerName}
                      </button>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#5A5F5B]">
                        <span>{lead.financingStatus}</span>
                        {(lead.commentCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[#315C49] font-semibold">
                            <MessageSquare className="h-3 w-3" />
                            {lead.commentCount}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#202321]">{lead.buyerPhone}</div>
                      <div className="max-w-[160px] truncate text-[11px] text-[#5A5F5B]">
                        {lead.buyerEmail || 'No email provided'}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <Link
                        to={`/properties/${lead.propertyId}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#315C49] hover:underline"
                      >
                        <span className="max-w-[180px] truncate">{lead.propertyTitle}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </Link>
                      {lead.propertyLocation && (
                        <div className="text-[10px] text-[#5A5F5B]">{lead.propertyLocation}</div>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 font-bold text-[#202321]">
                      {formatINR(lead.listedPrice)}
                    </td>

                    <td className="px-4 py-3.5 text-[#202321]">
                      <span className="inline-block rounded-lg bg-[#EAE6DE]/70 px-2 py-1 text-[11px] font-medium">
                        {lead.inquiryType}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      {role === 'admin' ? (
                        <select
                          aria-label={`Assign lead ${lead.buyerName}`}
                          value={lead.assignedEmployeeId || ''}
                          disabled={isMutating}
                          onChange={(e) =>
                            onAssignLead(lead.id, e.target.value ? e.target.value : null)
                          }
                          className="w-36 rounded-lg border border-[#E5E0D5] bg-[#F8F7F4] px-2 py-1.5 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
                        >
                          <option value="">Unassigned Pool</option>
                          {employees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name}
                            </option>
                          ))}
                        </select>
                      ) : isUnassigned ? (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => onClaimLead(lead.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#E8EFEA] px-2.5 py-1 text-[11px] font-semibold text-[#315C49] transition hover:bg-[#315C49] hover:text-white disabled:opacity-50"
                        >
                          <Hand className="h-3 w-3" />
                          Claim Lead
                        </button>
                      ) : (
                        <span className="font-semibold text-[#202321]">
                          {lead.assignedEmployeeId === currentUserId
                            ? 'Assigned to You'
                            : lead.assignedEmployeeName || 'Assigned'}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Lead status for ${lead.buyerName}`}
                        value={lead.leadStatus}
                        disabled={isMutating || !canChangeStatus}
                        title={
                          canChangeStatus
                            ? 'Update lead status'
                            : 'Claim this lead from the pool before updating status'
                        }
                        onChange={(e) =>
                          onStatusChange(lead.id, e.target.value as LeadStatus)
                        }
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                          STATUS_BADGE_CLASSES[lead.leadStatus]
                        }`}
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D5] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#202321] hover:border-[#315C49] hover:text-[#315C49]"
                          title="View Lead Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </button>
                        {role === 'admin' && (
                          <>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => onArchiveLead(lead.id, !lead.archivedAt)}
                              className="rounded-lg border border-[#E5E0D5] bg-white p-1.5 text-[#5A5F5B] hover:border-[#315C49] hover:text-[#315C49]"
                              title={lead.archivedAt ? 'Restore Lead' : 'Archive Lead'}
                            >
                              {lead.archivedAt ? (
                                <ArchiveRestore className="h-3.5 w-3.5" />
                              ) : (
                                <Archive className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => onDeleteLead(lead.id)}
                              className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                              title="Delete Spam Entry"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Stacked Inquiry Cards */}
      <div className="space-y-3 md:hidden">
        {leads.map((lead) => {
          const isMutating = mutatingLeadId === lead.id;
          const isUnassigned = !lead.assignedEmployeeId;
          const canChangeStatus = canEmployeeEditStatus(lead);
          return (
            <div
              key={lead.id}
              className="rounded-2xl border border-[#E5E0D5] bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-[#5A5F5B] uppercase">
                    {lead.referenceId} • {formatDateTime(lead.createdAt)}
                  </span>
                  <h4 className="mt-0.5 text-sm font-bold text-[#202321]">{lead.buyerName}</h4>
                  <p className="text-xs text-[#5A5F5B]">
                    {lead.buyerPhone}
                    {lead.buyerEmail ? ` • ${lead.buyerEmail}` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                    STATUS_BADGE_CLASSES[lead.leadStatus]
                  }`}
                >
                  {lead.leadStatus}
                </span>
              </div>

              <div className="rounded-xl bg-[#F8F7F4] p-3 text-xs">
                <Link
                  to={`/properties/${lead.propertyId}`}
                  className="font-semibold text-[#315C49] hover:underline"
                >
                  {lead.propertyTitle}
                </Link>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#5A5F5B]">
                  <span>{lead.inquiryType}</span>
                  <span className="font-bold text-[#202321]">{formatINR(lead.listedPrice)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <select
                  aria-label={`Lead status for ${lead.buyerName}`}
                  value={lead.leadStatus}
                  disabled={isMutating || !canChangeStatus}
                  onChange={(e) => onStatusChange(lead.id, e.target.value as LeadStatus)}
                  className="rounded-lg border border-[#E5E0D5] bg-[#F8F7F4] px-2.5 py-1.5 text-xs font-semibold text-[#202321]"
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  {role === 'employee' && isUnassigned && (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => onClaimLead(lead.id)}
                      className="rounded-full bg-[#E8EFEA] px-3 py-1.5 text-xs font-semibold text-[#315C49]"
                    >
                      Claim
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectLead(lead.id)}
                    className="rounded-full bg-[#315C49] px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    View Details
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Server-Side Pagination Controls */}
      {data && data.total > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#E5E0D5] bg-white px-4 py-3 text-xs text-[#5A5F5B] sm:flex-row">
          <p>
            Showing{' '}
            <strong className="text-[#202321]">
              {(data.page - 1) * data.pageSize + 1}–
              {Math.min(data.page * data.pageSize, data.total)}
            </strong>{' '}
            of <strong className="text-[#202321]">{data.total}</strong> inquiries
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => onPageChange(data.page - 1)}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D5] px-3 py-1.5 font-semibold text-[#202321] hover:border-[#315C49] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold text-[#202321]">
              Page {data.page} of {data.totalPages}
            </span>
            <button
              type="button"
              disabled={data.page >= data.totalPages}
              onClick={() => onPageChange(data.page + 1)}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D5] px-3 py-1.5 font-semibold text-[#202321] hover:border-[#315C49] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
