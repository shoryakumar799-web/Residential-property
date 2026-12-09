import React from 'react';
import { Users } from 'lucide-react';
import { EmployeeStat } from '../../types';

interface EmployeeStatsPanelProps {
  employeeStats?: EmployeeStat[];
  isLoading: boolean;
}

export const EmployeeStatsPanel: React.FC<EmployeeStatsPanelProps> = ({
  employeeStats = [],
  isLoading,
}) => {
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
        <div className="h-5 w-48 rounded skeleton-shimmer" />
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="h-24 rounded-xl skeleton-shimmer" />
          <div className="h-24 rounded-xl skeleton-shimmer" />
          <div className="h-24 rounded-xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (employeeStats.length === 0) return null;

  return (
    <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-[#202321]">
            <Users className="h-4 w-4 text-[#315C49]" />
            Employee-Wise Lead Performance
          </h3>
          <p className="mt-0.5 text-xs text-[#5A5F5B]">
            Active lead allocation, scheduled visits, and conversions across internal advisors.
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {employeeStats.map((emp) => (
          <div
            key={emp.employeeId}
            className="rounded-xl border border-[#EAE6DE] bg-[#F8F7F4] p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#202321]">{emp.name}</p>
                <p className="text-[11px] text-[#5A5F5B]">
                  {emp.city} • {emp.employeeId}
                </p>
              </div>
              <span className="rounded-full bg-[#E8EFEA] px-2.5 py-0.5 text-[11px] font-bold text-[#315C49]">
                {emp.conversionRate}% Conv.
              </span>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2 border-t border-[#E5E0D5] pt-3 text-center">
              <div>
                <p className="text-sm font-extrabold text-[#202321]">{emp.totalAssigned}</p>
                <p className="text-[10px] text-[#5A5F5B]">Assigned</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-sky-800">{emp.newCount}</p>
                <p className="text-[10px] text-[#5A5F5B]">New</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#315C49]">{emp.siteVisitsScheduled}</p>
                <p className="text-[10px] text-[#5A5F5B]">Visits</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-emerald-800">{emp.closedConverted}</p>
                <p className="text-[10px] text-[#5A5F5B]">Closed</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
