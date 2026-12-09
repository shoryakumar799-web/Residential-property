export const INQUIRY_TYPES = [
  'Schedule a Site Visit',
  'Request Price Breakdown',
  'Ask a Question',
  'Ready to Make an Offer',
];

export const FINANCING_STATUSES = ['Self-Funded', 'Home Loan Required'];

export const LEAD_STATUSES = [
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Negotiating',
  'Closed',
  'Not Interested',
];

export const COMMENT_KINDS = ['Note', 'Call Summary', 'Follow-up'];

export function sanitizeText(value, maxLen = 1000, allowNewlines = false) {
  if (typeof value !== 'string') return '';
  // Strip ASCII control characters except optional newline/tab
  const pattern = allowNewlines ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  return value.replace(pattern, '').trim().slice(0, maxLen);
}

export function normalizeAndValidatePhone(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Phone number is required.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Phone number is required.' };
  }

  const digitsOnly = trimmed.replace(/[\s\-().]/g, '');

  // Indian mobile: 10 digits starting with 6-9, or 0 + 10 digits, or +91/91 + 10 digits
  const indianMatch = digitsOnly.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  if (indianMatch) {
    const local10 = indianMatch[1];
    return {
      valid: true,
      normalized: `+91 ${local10.slice(0, 5)} ${local10.slice(5)}`,
      fingerprint: `+91${local10}`,
    };
  }

  // International E.164 format: + followed by country code (non-0) and 7..14 digits total
  const intlMatch = digitsOnly.match(/^\+([1-9]\d{7,14})$/);
  if (intlMatch) {
    // Reject invalid +91 numbers that didn't match Indian mobile rules above
    if (intlMatch[1].startsWith('91')) {
      return {
        valid: false,
        error: 'Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9.',
      };
    }
    return {
      valid: true,
      normalized: `+${intlMatch[1]}`,
      fingerprint: `+${intlMatch[1]}`,
    };
  }

  return {
    valid: false,
    error: 'Enter a valid 10-digit Indian mobile number or international format (e.g. +44 7700 900412).',
  };
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validateInquiryPayload(body) {
  const errors = {};

  const propertyId = sanitizeText(body.propertyId, 80);
  if (!propertyId) {
    errors.propertyId = 'Property reference is required.';
  }

  const buyerName = sanitizeText(body.buyerName, 120);
  if (buyerName.length < 2) {
    errors.buyerName = 'Full name must be at least 2 characters.';
  } else if (buyerName.length > 100) {
    errors.buyerName = 'Full name cannot exceed 100 characters.';
  }

  const phoneCheck = normalizeAndValidatePhone(body.buyerPhone);
  if (!phoneCheck.valid) {
    errors.buyerPhone = phoneCheck.error;
  }

  const buyerEmailRaw = typeof body.buyerEmail === 'string' ? sanitizeText(body.buyerEmail, 150) : '';
  if (buyerEmailRaw && !isValidEmail(buyerEmailRaw)) {
    errors.buyerEmail = 'Please enter a valid email address.';
  }

  const inquiryType = sanitizeText(body.inquiryType, 60);
  if (!INQUIRY_TYPES.includes(inquiryType)) {
    errors.inquiryType = 'Please select a valid inquiry type.';
  }

  let preferredDateTime = null;
  if (body.preferredDateTime !== undefined && body.preferredDateTime !== null && String(body.preferredDateTime).trim() !== '') {
    const rawDt = String(body.preferredDateTime).trim();
    const parsed = new Date(rawDt);
    if (Number.isNaN(parsed.getTime())) {
      errors.preferredDateTime = 'Please enter a valid preferred date and time.';
    } else if (parsed.getTime() < Date.now() - 60_000) {
      errors.preferredDateTime = 'Preferred date and time cannot be in the past.';
    } else {
      preferredDateTime = parsed.toISOString();
    }
  }

  const financingStatus = sanitizeText(body.financingStatus, 40);
  if (!FINANCING_STATUSES.includes(financingStatus)) {
    errors.financingStatus = 'Please select a valid financing status.';
  }

  const rawNotes = typeof body.notes === 'string' ? body.notes : '';
  const notesTrimmed = sanitizeText(rawNotes, 2000, true);
  if (notesTrimmed.length > 1000) {
    errors.notes = 'Additional notes cannot exceed 1000 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      propertyId,
      buyerName,
      buyerPhone: phoneCheck.normalized || '',
      phoneFingerprint: phoneCheck.fingerprint || '',
      buyerEmail: buyerEmailRaw || null,
      inquiryType,
      preferredDateTime,
      financingStatus,
      notes: notesTrimmed || null,
    },
  };
}

export function validateCommentPayload(body) {
  const errors = {};
  const commentText = sanitizeText(body.commentText, 1600, true);
  if (commentText.length < 2) {
    errors.commentText = 'Comment must be at least 2 characters.';
  } else if (commentText.length > 1500) {
    errors.commentText = 'Comment cannot exceed 1500 characters.';
  }

  const commentKind = body.commentKind ? sanitizeText(body.commentKind, 30) : 'Note';
  if (!COMMENT_KINDS.includes(commentKind)) {
    errors.commentKind = 'Invalid comment category.';
  }

  let nextFollowupDate = null;
  if (body.nextFollowupDate !== undefined && body.nextFollowupDate !== null && String(body.nextFollowupDate).trim() !== '') {
    const raw = String(body.nextFollowupDate).trim();
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      errors.nextFollowupDate = 'Invalid follow-up date.';
    } else {
      nextFollowupDate = raw.slice(0, 32);
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      commentText,
      commentKind,
      nextFollowupDate,
    },
  };
}

export function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
