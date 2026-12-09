import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  Clock,
  ExternalLink,
  Hand,
  History,
  Lock,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  addLeadComment,
  archiveLead,
  assignLead,
  claimLead,
  deleteLead,
  fetchLeadDetails,
  updateLeadStatus,
} from '../../services/apiClient';
import { useMarketplace } from '../../context/MarketplaceContext';
import { CommentKind, EmployeeSummary, LeadStatus } from '../../types';
import { formatDate, formatDateTime, formatFullINR, formatINR } from '../../utils/format';
import { ErrorState, SafeImage } from '../StateViews';
import { COMMENT_KINDS, LEAD_STATUSES, STATUS_BADGE_CLASSES } from './leadConstants';

interface LeadDetailsDrawerProps {
  leadId: string | null;
  onClose: () => void;
  role: 'admin' | 'employee';
  currentUserId: string;
  employees: EmployeeSummary[];
}

export const LeadDetailsDrawer: React.FC<LeadDetailsDrawerProps> = ({
  leadId,
  onClose,
  role,
  currentUserId,
  employees,
}) => {
  const queryClient = useQueryClient();
  const { pushToast } = useMarketplace();

  const [commentText, setCommentText] = useState('');
  const [commentKind, setCommentKind] = useState<CommentKind>('Call Summary');
  const [nextFollowupDate, setNextFollowupDate] = useState('');
  const [commentError, setCommentError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['lead-detail', leadId],
    queryFn: () => fetchLeadDetails(leadId!),
    enabled: Boolean(leadId),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['lead-detail', leadId] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
    queryClient.invalidateQueries({ queryKey: ['lead-stats'] });
  };

  const statusMutation = useMutation({
    mutationFn: (status: LeadStatus) => updateLeadStatus(leadId!, status),
    onSuccess: (updated) => {
      invalidateAll();
      pushToast({
        title: 'Lead Status Updated',
        description: `Status set to ${updated.leadStatus}`,
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Status Update Failed', description: err.message, tone: 'error' });
    },
  });

  const claimMutation = useMutation({
    mutationFn: () => claimLead(leadId!),
    onSuccess: () => {
      invalidateAll();
      pushToast({ title: 'Lead Claimed', description: 'Lead is now assigned to you.', tone: 'success' });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Could Not Claim Lead', description: err.message, tone: 'error' });
    },
  });

  const assignMutation = useMutation({
    mutationFn: (employeeId: string | null) => assignLead(leadId!, employeeId),
    onSuccess: (updated) => {
      invalidateAll();
      pushToast({
        title: 'Lead Assignment Updated',
        description: updated.assignedEmployeeName
          ? `Assigned to ${updated.assignedEmployeeName}`
          : 'Moved to Unassigned Pool',
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Assignment Failed', description: err.message, tone: 'error' });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (archived: boolean) => archiveLead(leadId!, archived),
    onSuccess: (updated) => {
      invalidateAll();
      pushToast({
        title: updated.archivedAt ? 'Lead Archived' : 'Lead Restored',
        tone: 'info',
      });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Archive Action Failed', description: err.message, tone: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteLead(leadId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['lead-stats'] });
      pushToast({ title: 'Spam Lead Deleted', tone: 'info' });
      onClose();
    },
    onError: (err: Error) => {
      pushToast({ title: 'Delete Failed', description: err.message, tone: 'error' });
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      addLeadComment(leadId!, {
        commentText: commentText.trim(),
        commentKind,
        nextFollowupDate: nextFollowupDate || undefined,
      }),
    onSuccess: () => {
      setCommentText('');
      setNextFollowupDate('');
      setCommentError('');
      invalidateAll();
      pushToast({ title: 'Internal Note Added', tone: 'success' });
    },
    onError: (err: Error) => {
      setCommentError(err.message);
      pushToast({ title: 'Unable to Save Comment', description: err.message, tone: 'error' });
    },
  });

  if (!leadId) return null;

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (commentText.trim().length < 2) {
      setCommentError('Please enter at least 2 characters.');
      return;
    }
    setCommentError('');
    commentMutation.mutate();
  };

  const lead = detailQuery.data?.lead;
  const comments = detailQuery.data?.comments || [];
  const activities = detailQuery.data?.activities || [];
  const canUpdateStatus =
    lead && (role === 'admin' || lead.assignedEmployeeId === currentUserId);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Lead Details Drawer"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#F8F7F4] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#E5E0D5] bg-white px-6 py-4">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
              Lead Dossier {lead ? `• ${lead.referenceId}` : ''}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#202321]">
              {lead ? lead.buyerName : 'Loading Inquiry...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#E5E0D5] p-2 text-[#5A5F5B] hover:bg-[#F8F7F4] hover:text-[#202321]"
            aria-label="Close lead details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {detailQuery.isLoading ? (
            <div className="space-y-4">
              <div className="h-32 rounded-2xl skeleton-shimmer" />
              <div className="h-44 rounded-2xl skeleton-shimmer" />
              <div className="h-56 rounded-2xl skeleton-shimmer" />
            </div>
          ) : detailQuery.isError || !lead ? (
            <ErrorState
              title="Unable to load lead details"
              message={(detailQuery.error as Error)?.message || 'Lead record unavailable.'}
              onRetry={() => detailQuery.refetch()}
            />
          ) : (
            <>
              {/* Property Information Card */}
              <section className="rounded-2xl border border-[#E5E0D5] bg-white p-4">
                <p className="text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                  Property Information
                </p>
                <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#EAE6DE] sm:w-32">
                    <SafeImage
                      src={lead.propertyImage}
                      alt={lead.propertyTitle}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded bg-[#EAE6DE] px-2 py-0.5 text-[10px] font-bold text-[#202321]">
                        {lead.propertyId}
                      </span>
                      <span
                        className="text-base font-extrabold text-[#315C49]"
                        title={formatFullINR(lead.listedPrice)}
                      >
                        {formatINR(lead.listedPrice)}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-[#202321]">{lead.propertyTitle}</h3>
                    {lead.propertyLocation && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5A5F5B]">
                        <MapPin className="h-3.5 w-3.5 text-[#315C49]" />
                        {lead.propertyLocation}
                      </p>
                    )}
                    <Link
                      to={`/properties/${lead.propertyId}`}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#315C49] hover:underline"
                    >
                      Open Property Details
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </section>

              {/* Buyer Information Card */}
              <section className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
                <p className="text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                  Buyer Information
                </p>
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="text-[11px] text-[#5A5F5B]">Full Name</span>
                    <p className="mt-0.5 font-bold text-[#202321]">{lead.buyerName}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="flex items-center gap-1 text-[11px] text-[#5A5F5B]">
                      <Phone className="h-3 w-3 text-[#315C49]" />
                      Phone Number
                    </span>
                    <p className="mt-0.5 font-bold text-[#202321]">{lead.buyerPhone}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="flex items-center gap-1 text-[11px] text-[#5A5F5B]">
                      <Mail className="h-3 w-3 text-[#315C49]" />
                      Email Address
                    </span>
                    <p className="mt-0.5 font-semibold text-[#202321]">
                      {lead.buyerEmail || 'Not provided'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="flex items-center gap-1 text-[11px] text-[#5A5F5B]">
                      <Wallet className="h-3 w-3 text-[#315C49]" />
                      Financing Status
                    </span>
                    <p className="mt-0.5 font-bold text-[#202321]">{lead.financingStatus}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F4] p-3 sm:col-span-2">
                    <span className="flex items-center gap-1 text-[11px] text-[#5A5F5B]">
                      <Clock className="h-3 w-3 text-[#315C49]" />
                      Preferred Date & Time (Requested Slot)
                    </span>
                    <p className="mt-0.5 font-semibold text-[#202321]">
                      {lead.preferredDateTime
                        ? formatDateTime(lead.preferredDateTime)
                        : 'No specific appointment time requested'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-[#EAE6DE] bg-[#F8F7F4] p-3.5">
                  <p className="text-[11px] font-semibold text-[#5A5F5B]">
                    Additional Notes / Questions
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#202321]">
                    {lead.notes || 'No additional notes submitted by buyer.'}
                  </p>
                </div>
              </section>

              {/* Lead Management Card */}
              <section className="rounded-2xl border border-[#E5E0D5] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                    Lead Management
                  </p>
                  <span
                    className={`rounded-full border px-3 py-0.5 text-[11px] font-bold ${
                      STATUS_BADGE_CLASSES[lead.leadStatus]
                    }`}
                  >
                    {lead.leadStatus}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="text-[11px] text-[#5A5F5B]">Reference ID</span>
                    <p className="mt-0.5 font-bold text-[#202321]">{lead.referenceId}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="text-[11px] text-[#5A5F5B]">Inquiry Type</span>
                    <p className="mt-0.5 font-bold text-[#202321]">{lead.inquiryType}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F4] p-3">
                    <span className="text-[11px] text-[#5A5F5B]">Submission Date</span>
                    <p className="mt-0.5 font-semibold text-[#202321]">
                      {formatDateTime(lead.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      Update Lead Status
                    </label>
                    <select
                      value={lead.leadStatus}
                      disabled={statusMutation.isPending || !canUpdateStatus}
                      onChange={(e) => statusMutation.mutate(e.target.value as LeadStatus)}
                      className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-semibold text-[#202321] focus:border-[#315C49] focus:outline-none disabled:opacity-60"
                    >
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {!canUpdateStatus && (
                      <p className="mt-1 text-[11px] text-amber-700">
                        Claim this lead first to update its status.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202321]">
                      Assigned Employee
                    </label>
                    {role === 'admin' ? (
                      <select
                        value={lead.assignedEmployeeId || ''}
                        disabled={assignMutation.isPending}
                        onChange={(e) =>
                          assignMutation.mutate(e.target.value ? e.target.value : null)
                        }
                        className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-semibold text-[#202321] focus:border-[#315C49] focus:outline-none"
                      >
                        <option value="">Unassigned Pool</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.city})
                          </option>
                        ))}
                      </select>
                    ) : lead.assignedEmployeeId ? (
                      <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3 py-2 text-xs font-semibold text-[#202321]">
                        <UserCheck className="h-4 w-4 text-[#315C49]" />
                        <span>
                          {lead.assignedEmployeeId === currentUserId
                            ? 'Assigned to You'
                            : lead.assignedEmployeeName}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={claimMutation.isPending}
                        onClick={() => claimMutation.mutate()}
                        className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#315C49] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
                      >
                        <Hand className="h-3.5 w-3.5" />
                        {claimMutation.isPending ? 'Claiming...' : 'Claim Unassigned Lead'}
                      </button>
                    )}
                  </div>
                </div>

                {role === 'admin' && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F0ECE3] pt-3">
                    <button
                      type="button"
                      disabled={archiveMutation.isPending}
                      onClick={() => archiveMutation.mutate(!lead.archivedAt)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-4 py-1.5 text-xs font-semibold text-[#202321] hover:border-[#315C49]"
                    >
                      {lead.archivedAt ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore Lead
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive Lead
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Permanently delete inquiry ${lead.referenceId} from ${lead.buyerName}?`
                          )
                        ) {
                          deleteMutation.mutate();
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-4 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Spam Entry
                    </button>
                  </div>
                )}
              </section>

              {/* Internal Comment Thread */}
              <section className="rounded-2xl border border-[#E5E0D5] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                      <Lock className="h-3.5 w-3.5" />
                      Internal Comment Thread
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5A5F5B]">
                      Private to authorized staff — never visible to buyers or public APIs.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EAE6DE] px-2.5 py-0.5 text-[11px] font-bold text-[#202321]">
                    {comments.length} {comments.length === 1 ? 'Note' : 'Notes'}
                  </span>
                </div>

                <form onSubmit={handleCommentSubmit} className="space-y-3 rounded-xl bg-[#F8F7F4] p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#202321]">
                        Entry Type
                      </label>
                      <select
                        value={commentKind}
                        onChange={(e) => setCommentKind(e.target.value as CommentKind)}
                        className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-white px-3 py-2 text-xs font-medium text-[#202321] focus:border-[#315C49] focus:outline-none"
                      >
                        {COMMENT_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="flex items-center gap-1 text-[11px] font-semibold text-[#202321]">
                        <Calendar className="h-3 w-3 text-[#315C49]" />
                        Next Follow-up Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={nextFollowupDate}
                        onChange={(e) => setNextFollowupDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-white px-3 py-1.5 text-xs text-[#202321] focus:border-[#315C49] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <textarea
                      rows={3}
                      value={commentText}
                      onChange={(e) => {
                        setCommentText(e.target.value);
                        if (commentError) setCommentError('');
                      }}
                      placeholder="Log call summary, financing discussion, site visit feedback, or next follow-up plan..."
                      className="w-full rounded-xl border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-xs text-[#202321] focus:border-[#315C49] focus:outline-none"
                    />
                    {commentError && (
                      <p className="mt-1 text-xs text-red-600">{commentError}</p>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={commentMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#315C49] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      {commentMutation.isPending ? 'Saving...' : 'Add Internal Comment'}
                    </button>
                  </div>
                </form>

                {comments.length === 0 ? (
                  <p className="py-3 text-center text-xs text-[#5A5F5B]">
                    No internal comments recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-[#EAE6DE] bg-[#F8F7F4]/60 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#202321]">{c.authorName}</span>
                            <span className="rounded bg-[#E8EFEA] px-2 py-0.5 text-[10px] font-bold text-[#315C49] uppercase">
                              {c.commentKind}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#5A5F5B]">
                            {formatDateTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#202321]">
                          {c.commentText}
                        </p>
                        {c.nextFollowupDate && (
                          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            <Calendar className="h-3 w-3" />
                            Follow-up scheduled: {formatDate(c.nextFollowupDate)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Lead Activity / Audit History */}
              <section className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                  <History className="h-3.5 w-3.5" />
                  Activity & Audit History
                </p>
                <div className="mt-3 space-y-2.5">
                  {activities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-3 border-l-2 border-[#315C49]/35 pl-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#202321]">
                          <span className="uppercase text-[#315C49]">{act.actionType}</span>
                          {' — '}
                          {act.previousValue && act.newValue
                            ? `${act.previousValue} → ${act.newValue}`
                            : act.newValue || ''}
                        </p>
                        <p className="text-[11px] text-[#5A5F5B]">
                          By {act.actorName} ({act.actorRole})
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] text-[#5A5F5B]">
                        {formatDateTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
