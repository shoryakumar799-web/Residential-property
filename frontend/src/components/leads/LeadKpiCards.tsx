import React from 'react';
import { CalendarCheck, CheckCircle2, Inbox, Sparkles } from 'lucide-react';
import { LeadStats } from '../../types';

interface LeadKpiCardsProps {
  stats?: LeadStats;
  isLoading: boolean;
  role: 'admin' | 'employee';
}

export const LeadKpiCards: React.FC<LeadKpiCardsProps> = ({ stats, isLoading, role }) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
            <div className="h-3.5 w-24 rounded skeleton-shimmer" />
            <div className="mt-3 h-8 w-16 rounded skeleton-shimmer" />
            <div className="mt-2 h-3 w-32 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>
    );
  }

  const cards = [
    {
      label: 'Total Inquiries',
      value: stats?.totalInquiries ?? 0,
      sub:
        role === 'employee'
          ? `${stats?.myAssignedCount ?? 0} assigned • ${stats?.unassignedCount ?? 0} in pool`
          : `${stats?.unassignedCount ?? 0} awaiting assignment`,
      icon: Inbox,
      accent: 'text-[#202321]',
      badgeBg: 'bg-[#F8F7F4] text-[#315C49]',
    },
    {
      label: 'New Today',
      value: stats?.newToday ?? 0,
      sub: 'Submitted in last 24h window',
      icon: Sparkles,
      accent: 'text-sky-800',
      badgeBg: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Site Visits Scheduled',
      value: stats?.siteVisitsScheduled ?? 0,
      sub: 'Active walkthrough pipeline',
      icon: CalendarCheck,
      accent: 'text-[#315C49]',
      badgeBg: 'bg-[#E8EFEA] text-[#315C49]',
    },
    {
      label: 'Closed / Converted',
      value: stats?.closedConverted ?? 0,
      sub: 'Successfully converted leads',
      icon: CheckCircle2,
      accent: 'text-emerald-800',
      badgeBg: 'bg-emerald-50 text-emerald-700',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl border border-[#E5E0D5] bg-white p-5 transition hover:border-[#315C49]/35"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#5A5F5B]">{card.label}</p>
              <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.badgeBg}`}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className={`mt-2 text-3xl font-extrabold tracking-tight ${card.accent}`}>
              {card.value}
            </p>
            <p className="mt-1 text-[11px] text-[#5A5F5B]">{card.sub}</p>
          </div>
        );
      })}
    </div>
  );
};
