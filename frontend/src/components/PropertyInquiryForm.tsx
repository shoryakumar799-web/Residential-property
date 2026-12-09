import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import {
  ApiError,
  fetchInquiryConfirmation,
  submitPropertyInquiry,
} from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  FinancingStatus,
  InquiryConfirmation,
  InquiryType,
  Property,
} from '../types';
import {
  formatDateTime,
  formatFullINR,
  formatINR,
  isValidEmail,
  isValidInquiryPhone,
} from '../utils/format';
import { SafeImage } from './StateViews';

const INQUIRY_TYPES: InquiryType[] = [
  'Schedule a Site Visit',
  'Request Price Breakdown',
  'Ask a Question',
  'Ready to Make an Offer',
];

const FINANCING_OPTIONS: FinancingStatus[] = ['Self-Funded', 'Home Loan Required'];
const MAX_NOTES_LENGTH = 1000;

interface PropertyInquiryFormProps {
  property: Property;
  onReturnToProperty?: () => void;
}

function getLocalMinDateTime(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

export const PropertyInquiryForm: React.FC<PropertyInquiryFormProps> = ({
  property,
  onReturnToProperty,
}) => {
  const { user } = useAuth();
  const { pushToast } = useMarketplace();

  const [buyerName, setBuyerName] = useState(user?.role === 'buyer' ? user.name : '');
  const [buyerPhone, setBuyerPhone] = useState(user?.role === 'buyer' ? user.phone : '');
  const [buyerEmail, setBuyerEmail] = useState(user?.role === 'buyer' ? user.email : '');
  const [inquiryType, setInquiryType] = useState<InquiryType>('Schedule a Site Visit');
  const [preferredDateTime, setPreferredDateTime] = useState('');
  const [financingStatus, setFinancingStatus] = useState<FinancingStatus>('Self-Funded');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<InquiryConfirmation | null>(null);

  const minDateTime = useMemo(() => getLocalMinDateTime(), []);

  const mutation = useMutation({
    mutationFn: submitPropertyInquiry,
    onSuccess: async (created) => {
      setFormBannerError(null);
      let verified = created;
      if (created.confirmationToken) {
        try {
          verified = await fetchInquiryConfirmation(
            created.referenceId,
            created.confirmationToken
          );
        } catch {
          // Keep initial safe confirmation response if follow-up lookup fails
        }
      }
      setConfirmation(verified);
      pushToast({
        title: 'Property Inquiry Submitted',
        description: `Reference ${verified.referenceId} recorded for ${verified.propertyTitle}.`,
        tone: 'success',
      });
    },
    onError: (err: Error) => {
      if (err instanceof ApiError && err.fieldErrors) {
        setErrors(err.fieldErrors);
      }
      setFormBannerError(err.message);
      pushToast({
        title: 'Submission Failed',
        description: err.message,
        tone: 'error',
      });
    },
  });

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    const trimmedName = buyerName.trim();
    if (trimmedName.length < 2) {
      nextErrors.buyerName = 'Full name must be at least 2 characters.';
    } else if (trimmedName.length > 100) {
      nextErrors.buyerName = 'Full name cannot exceed 100 characters.';
    }

    if (!isValidInquiryPhone(buyerPhone)) {
      nextErrors.buyerPhone =
        'Enter a valid 10-digit Indian mobile number or international format (e.g. +44 7700 900412).';
    }

    const trimmedEmail = buyerEmail.trim();
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      nextErrors.buyerEmail = 'Please enter a valid email address.';
    }

    if (preferredDateTime) {
      const selected = new Date(preferredDateTime);
      if (Number.isNaN(selected.getTime())) {
        nextErrors.preferredDateTime = 'Please select a valid date and time.';
      } else if (selected.getTime() < Date.now() - 60_000) {
        nextErrors.preferredDateTime = 'Preferred date and time cannot be in the past.';
      }
    }

    if (notes.trim().length > MAX_NOTES_LENGTH) {
      nextErrors.notes = `Additional notes cannot exceed ${MAX_NOTES_LENGTH} characters.`;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mutation.isPending) return;
    setFormBannerError(null);
    if (!validate()) return;

    mutation.mutate({
      propertyId: property.id,
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.trim(),
      buyerEmail: buyerEmail.trim() || undefined,
      inquiryType,
      preferredDateTime: preferredDateTime ? new Date(preferredDateTime).toISOString() : undefined,
      financingStatus,
      notes: notes.trim() || undefined,
    });
  };

  const handleResetToProperty = () => {
    setConfirmation(null);
    setNotes('');
    setPreferredDateTime('');
    setFormBannerError(null);
    setErrors({});
    onReturnToProperty?.();
  };

  return (
    <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5 sm:p-6 shadow-xs">
      {/* Automatic Property Context Summary */}
      <div className="flex items-center gap-3.5 rounded-xl border border-[#EAE6DE] bg-[#F8F7F4] p-3">
        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[#EAE6DE]">
          <SafeImage
            src={property.images[0]}
            alt={property.title}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded bg-[#E8EFEA] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#315C49] uppercase">
              {property.id}
            </span>
            <span
              className="text-sm font-extrabold text-[#315C49]"
              title={formatFullINR(property.priceInr)}
            >
              {formatINR(property.priceInr)}
            </span>
          </div>
          <p className="mt-1 truncate text-sm font-bold text-[#202321]">{property.title}</p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#5A5F5B]">
            <MapPin className="h-3 w-3 shrink-0 text-[#315C49]" />
            {property.locality}, {property.city}
          </p>
        </div>
      </div>

      {confirmation ? (
        <div className="mt-5 rounded-2xl border border-[#315C49]/20 bg-[#E8EFEA]/55 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#315C49] text-white">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-xl font-bold text-[#202321]">
            Thank You for Your Interest!
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5A5F5B]">
            Your property inquiry has been successfully submitted. Our team will contact you soon.
          </p>

          <dl className="mt-5 space-y-2.5 rounded-xl border border-[#E5E0D5] bg-white p-4 text-left text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="font-medium text-[#5A5F5B]">Inquiry Reference ID</dt>
              <dd className="font-bold text-[#315C49]">{confirmation.referenceId}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="font-medium text-[#5A5F5B]">Property Title</dt>
              <dd className="max-w-[60%] truncate text-right font-semibold text-[#202321]">
                {confirmation.propertyTitle}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="font-medium text-[#5A5F5B]">Inquiry Type</dt>
              <dd className="font-semibold text-[#202321]">{confirmation.inquiryType}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="font-medium text-[#5A5F5B]">Submission Date</dt>
              <dd className="font-semibold text-[#202321]">
                {formatDateTime(confirmation.submittedAt)}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={handleResetToProperty}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#315C49] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#264839]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Property Details
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <h3 className="text-lg font-bold text-[#202321]">Property Inquiry Form</h3>
            <p className="mt-0.5 text-xs text-[#5A5F5B]">
              Connect with our residential advisory team for pricing, floor plans, or a private viewing.
            </p>
          </div>

          {formBannerError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {formBannerError}
            </div>
          )}

          <div>
            <label htmlFor="inq-buyer-name" className="block text-xs font-semibold text-[#202321]">
              Full Name <span className="text-red-600">*</span>
            </label>
            <input
              id="inq-buyer-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={buyerName}
              onChange={(e) => {
                setBuyerName(e.target.value);
                if (errors.buyerName) setErrors((p) => ({ ...p, buyerName: '' }));
              }}
              placeholder="Aarav Singhania"
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
            {errors.buyerName && (
              <p className="mt-1 text-xs text-red-600">{errors.buyerName}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="inq-buyer-phone" className="block text-xs font-semibold text-[#202321]">
                Phone Number <span className="text-red-600">*</span>
              </label>
              <input
                id="inq-buyer-phone"
                type="tel"
                required
                value={buyerPhone}
                onChange={(e) => {
                  setBuyerPhone(e.target.value);
                  if (errors.buyerPhone) setErrors((p) => ({ ...p, buyerPhone: '' }));
                }}
                placeholder="+91 98201 44510"
                className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-[#5A5F5B]">
                Indian mobile or international (+country code)
              </p>
              {errors.buyerPhone && (
                <p className="mt-0.5 text-xs text-red-600">{errors.buyerPhone}</p>
              )}
            </div>

            <div>
              <label htmlFor="inq-buyer-email" className="block text-xs font-semibold text-[#202321]">
                Email Address <span className="font-normal text-[#5A5F5B]">(Optional)</span>
              </label>
              <input
                id="inq-buyer-email"
                type="email"
                value={buyerEmail}
                onChange={(e) => {
                  setBuyerEmail(e.target.value);
                  if (errors.buyerEmail) setErrors((p) => ({ ...p, buyerEmail: '' }));
                }}
                placeholder="aarav@domain.in"
                className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
              />
              {errors.buyerEmail && (
                <p className="mt-1 text-xs text-red-600">{errors.buyerEmail}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="inq-type" className="block text-xs font-semibold text-[#202321]">
              Inquiry Type <span className="text-red-600">*</span>
            </label>
            <select
              id="inq-type"
              value={inquiryType}
              onChange={(e) => setInquiryType(e.target.value as InquiryType)}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            >
              {INQUIRY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {errors.inquiryType && (
              <p className="mt-1 text-xs text-red-600">{errors.inquiryType}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="inq-preferred-dt"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#202321]"
            >
              <CalendarClock className="h-3.5 w-3.5 text-[#315C49]" />
              Preferred Date and Time <span className="font-normal text-[#5A5F5B]">(Optional)</span>
            </label>
            <input
              id="inq-preferred-dt"
              type="datetime-local"
              min={minDateTime}
              value={preferredDateTime}
              onChange={(e) => {
                setPreferredDateTime(e.target.value);
                if (errors.preferredDateTime) setErrors((p) => ({ ...p, preferredDateTime: '' }));
              }}
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
            <p className="mt-1 text-[10px] text-[#5A5F5B]">
              Preferred appointment request only — our advisor will confirm availability.
            </p>
            {errors.preferredDateTime && (
              <p className="mt-0.5 text-xs text-red-600">{errors.preferredDateTime}</p>
            )}
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#202321]">
              Financing Status <span className="text-red-600">*</span>
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2.5">
              {FINANCING_OPTIONS.map((opt) => (
                <label
                  key={opt}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    financingStatus === opt
                      ? 'border-[#315C49] bg-[#E8EFEA] text-[#315C49]'
                      : 'border-[#E5E0D5] bg-[#F8F7F4] text-[#202321] hover:border-[#315C49]/40'
                  }`}
                >
                  <input
                    type="radio"
                    name={`financingStatus-${property.id}`}
                    value={opt}
                    checked={financingStatus === opt}
                    onChange={() => setFinancingStatus(opt)}
                    className="accent-[#315C49]"
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
            {errors.financingStatus && (
              <p className="mt-1 text-xs text-red-600">{errors.financingStatus}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="inq-notes" className="block text-xs font-semibold text-[#202321]">
                Additional Notes / Questions
              </label>
              <span className="text-[10px] text-[#5A5F5B]">
                {notes.length}/{MAX_NOTES_LENGTH}
              </span>
            </div>
            <textarea
              id="inq-notes"
              rows={3}
              maxLength={MAX_NOTES_LENGTH}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (errors.notes) setErrors((p) => ({ ...p, notes: '' }));
              }}
              placeholder="Share preferred floor plan questions, possession timeline, or specific viewing preferences..."
              className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm text-[#202321] focus:border-[#315C49] focus:bg-white focus:outline-none"
            />
            {errors.notes && <p className="mt-1 text-xs text-red-600">{errors.notes}</p>}
          </div>

          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#315C49] py-3 text-sm font-semibold text-white transition hover:bg-[#264839] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {mutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting Inquiry...
              </>
            ) : (
              'Submit Property Inquiry'
            )}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#5A5F5B]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#315C49]" />
            No payment required • Protected inquiry handling
          </p>
        </form>
      )}
    </div>
  );
};
