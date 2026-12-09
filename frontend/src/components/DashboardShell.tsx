import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export interface DashboardNavItem {
  id: string;
  label: string;
  badge?: number;
  icon: React.FC<{ className?: string }>;
}

interface DashboardShellProps {
  requiredRole: UserRole;
  portalTitle: string;
  portalSubtitle: string;
  navItems: DashboardNavItem[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  children: React.ReactNode;
}

const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  buyer: ['Save Shortlist', 'Schedule Property Tours', 'Send Owner Inquiries'],
  seller: ['Publish Owner Listings', 'Confirm Viewing Slots', 'Respond to Buyer Leads'],
  agent: ['Manage Client Inventory', 'Verify RERA Credentials', 'Coordinate Tours & Leads'],
  employee: ['Claim Unassigned Leads', 'Update Lead Status & Follow-ups', 'Log Private Call Comments'],
  admin: ['Manage & Assign All Leads', 'Export CSV & Team Analytics', 'Moderate Listings & RERA Audits'],
};

export const DashboardShell: React.FC<DashboardShellProps> = ({
  requiredRole,
  portalTitle,
  portalSubtitle,
  navItems,
  activeTab,
  onTabChange,
  children,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Role Permission Gate
  if (!user || user.role !== requiredRole) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <div className="rounded-3xl border border-[#E5E0D5] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-[#202321]">
            {!user ? 'Sign In Required' : 'Role Permission Restricted'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5A5F5B]">
            {!user
              ? `The ${portalTitle} requires an authenticated ${requiredRole} session.`
              : `You are currently signed in as a ${user.role.toUpperCase()} (${user.name}). Only accounts with ${requiredRole.toUpperCase()} permissions can access ${portalTitle}.`}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {user ? (
              <Link
                to={`/dashboard/${user.role}`}
                className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-[#F8F7F4] px-5 py-2.5 text-sm font-semibold text-[#202321]"
              >
                Go to {user.role.toUpperCase()} Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-[#F8F7F4] px-5 py-2.5 text-sm font-semibold text-[#202321]"
              >
                Go to Login
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4.5rem)] bg-[#F8F7F4]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Portal Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E0D5] pb-6 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#315C49] px-3 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase">
                {user.role} Workspace
              </span>
              <span className="text-xs font-medium text-[#5A5F5B]">{user.city}</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#202321] sm:text-3xl">
              {portalTitle}
            </h1>
            <p className="mt-1 text-xs text-[#5A5F5B] sm:text-sm">{portalSubtitle}</p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/search"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-4 py-2 text-xs font-semibold text-[#202321] hover:border-[#315C49]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Marketplace
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Role-Specific Sidebar Navigation */}
          <aside className="lg:col-span-3 space-y-5">
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-4">
              <div className="flex items-center gap-3 border-b border-[#F0ECE3] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8EFEA] font-bold text-[#315C49]">
                  {user.name
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#202321]">{user.name}</p>
                  <p className="truncate text-[11px] text-[#5A5F5B]">{user.email}</p>
                </div>
              </div>

              <nav className="mt-3 space-y-1" aria-label={`${requiredRole} dashboard navigation`}>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onTabChange(item.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                        active
                          ? 'bg-[#315C49] text-white'
                          : 'text-[#202321] hover:bg-[#F8F7F4]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-[#E8EFEA] text-[#315C49]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Active Role Permissions Card */}
            <div className="rounded-2xl border border-[#E5E0D5] bg-white p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#315C49] uppercase">
                <Building2 className="h-3.5 w-3.5" />
                Role Permissions
              </p>
              <ul className="mt-3 space-y-1.5 text-xs text-[#5A5F5B]">
                {ROLE_PERMISSIONS[requiredRole].map((perm) => (
                  <li key={perm} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#315C49]" />
                    {perm}
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Main Dashboard View */}
          <div className="lg:col-span-9">{children}</div>
        </div>
      </div>
    </div>
  );
};
