import React, { useState } from 'react';
import { AlertCircle, Building2, CheckCircle2, Info, RefreshCw, SearchX, X } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

export const SafeImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#E8EFEA] text-[#315C49] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Building2 className="h-9 w-9 opacity-60" strokeWidth={1.5} />
        <span className="mt-2 text-xs font-medium tracking-wide uppercase opacity-75">
          STAYNEST Architecture
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const PropertyCardSkeleton: React.FC = () => (
  <div className="overflow-hidden rounded-2xl border border-[#E5E0D5] bg-white">
    <div className="aspect-[16/10] w-full skeleton-shimmer" />
    <div className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="h-4 w-24 rounded-full skeleton-shimmer" />
        <div className="h-4 w-20 rounded-full skeleton-shimmer" />
      </div>
      <div className="space-y-2">
        <div className="h-5 w-4/5 rounded skeleton-shimmer" />
        <div className="h-4 w-3/5 rounded skeleton-shimmer" />
      </div>
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0ECE3]">
        <div className="h-4 rounded skeleton-shimmer" />
        <div className="h-4 rounded skeleton-shimmer" />
        <div className="h-4 rounded skeleton-shimmer" />
      </div>
      <div className="flex items-center justify-between pt-2">
        <div className="h-6 w-28 rounded skeleton-shimmer" />
        <div className="h-9 w-28 rounded-full skeleton-shimmer" />
      </div>
    </div>
  </div>
);

export const PropertyDetailSkeleton: React.FC = () => (
  <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
    <div className="h-6 w-64 rounded skeleton-shimmer" />
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="h-[420px] rounded-2xl lg:col-span-8 skeleton-shimmer" />
      <div className="grid grid-cols-2 gap-4 lg:col-span-4 lg:grid-cols-1">
        <div className="h-[200px] rounded-2xl skeleton-shimmer" />
        <div className="h-[200px] rounded-2xl skeleton-shimmer" />
      </div>
    </div>
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="h-10 w-3/4 rounded skeleton-shimmer" />
        <div className="h-24 w-full rounded-xl skeleton-shimmer" />
        <div className="h-44 w-full rounded-xl skeleton-shimmer" />
      </div>
      <div className="h-96 rounded-2xl lg:col-span-4 skeleton-shimmer" />
    </div>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D5CFC2] bg-white/70 px-6 py-16 text-center">
    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E8EFEA] text-[#315C49]">
      <SearchX className="h-7 w-7" strokeWidth={1.6} />
    </div>
    <h3 className="mt-5 text-xl font-semibold text-[#202321]">{title}</h3>
    <p className="mt-2 max-w-md text-sm leading-relaxed text-[#5A5F5B]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#315C49] px-5 py-2.5 text-sm font-medium text-[#F8F7F4] transition hover:bg-[#264839]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to load listings', message, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-12 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
      <AlertCircle className="h-6 w-6" />
    </div>
    <h3 className="mt-4 text-lg font-semibold text-[#202321]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm text-[#5A5F5B]">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#315C49] bg-white px-5 py-2 text-sm font-medium text-[#315C49] transition hover:bg-[#E8EFEA]"
      >
        <RefreshCw className="h-4 w-4" />
        Try Again
      </button>
    )}
  </div>
);

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useMarketplace();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2.5">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-start gap-3 rounded-xl border border-[#E5E0D5] bg-[#202321] px-4 py-3 text-[#F8F7F4] shadow-xl transition-all"
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          ) : toast.tone === 'info' ? (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9BC4B0]" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#86C7A7]" />
          )}
          <div className="flex-1 text-sm">
            <p className="font-semibold">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-[#D5CFC2] line-clamp-1">{toast.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-[#A8A399] hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
