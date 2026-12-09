import { CommentKind, InquiryType, LeadStatus } from '../../types';

export const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Negotiating',
  'Closed',
  'Not Interested',
];

export const INQUIRY_TYPES: InquiryType[] = [
  'Schedule a Site Visit',
  'Request Price Breakdown',
  'Ask a Question',
  'Ready to Make an Offer',
];

export const COMMENT_KINDS: CommentKind[] = ['Note', 'Call Summary', 'Follow-up'];

export const STATUS_BADGE_CLASSES: Record<LeadStatus, string> = {
  New: 'bg-sky-50 text-sky-800 border-sky-200',
  Contacted: 'bg-amber-50 text-amber-800 border-amber-200',
  'Site Visit Scheduled': 'bg-[#E8EFEA] text-[#315C49] border-[#315C49]/25',
  Negotiating: 'bg-purple-50 text-purple-800 border-purple-200',
  Closed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  'Not Interested': 'bg-stone-100 text-stone-600 border-stone-200',
};
