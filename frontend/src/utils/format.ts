export function formatINR(amount: number): string {
  if (amount >= 10000000) {
    const crores = amount / 10000000;
    return `₹${crores % 1 === 0 ? crores.toFixed(0) : crores.toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    const lakhs = amount / 100000;
    return `₹${lakhs % 1 === 0 ? lakhs.toFixed(0) : lakhs.toFixed(1)} L`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatFullINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatArea(sqFt: number): string {
  return `${new Intl.NumberFormat('en-IN').format(sqFt)} sq.ft.`;
}

export function isValidIndianPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-+()]/g, '');
  return /^(?:91|0)?[6-9]\d{9}$/.test(cleaned);
}

export function isValidInquiryPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return false;
  const cleaned = trimmed.replace(/[\s\-().]/g, '');
  if (/^(?:\+?91|0)?[6-9]\d{9}$/.test(cleaned)) {
    return true;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return !cleaned.startsWith('+91');
  }
  return false;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
