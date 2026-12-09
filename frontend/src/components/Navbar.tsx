import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Building2,
  Heart,
  MapPin,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { IS_FIXTURE_MODE } from '../services/apiClient';

const NAV_LINKS = [
  { label: 'Buy', to: '/buy' },
  { label: 'Search', to: '/search' },
  { label: 'Map Search', to: '/map' },
  { label: 'About Us', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const { favorites } = useMarketplace();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E0D5] bg-[#F8F7F4]/95 backdrop-blur-md">
      {IS_FIXTURE_MODE && (
        <div className="bg-[#315C49] px-4 py-1.5 text-center text-[11px] font-medium tracking-wide text-[#F8F7F4]">
          STAYNEST Isolated Frontend Preview — Displaying clearly labeled sample residential fixtures (`VITE_API_BASE_URL` not configured)
        </div>
      )}

      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#315C49] text-[#F8F7F4] transition-transform duration-300 group-hover:scale-105">
            <Building2 className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div className="leading-none">
            <span className="text-lg font-extrabold tracking-[0.14em] text-[#202321]">
              STAYNEST
            </span>
            <span className="mt-0.5 block text-[10px] font-medium tracking-[0.2em] text-[#5A5F5B] uppercase">
              Curated Homes
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-[#315C49] font-semibold'
                    : 'text-[#202321]/80 hover:text-[#315C49]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Controls */}
        <div className="hidden items-center gap-3 lg:flex">
          <Link
            to="/map"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#5A5F5B] transition hover:bg-[#EFECE5] hover:text-[#202321]"
          >
            <MapPin className="h-3.5 w-3.5 text-[#315C49]" />
            Explore Map
          </Link>

          <Link
            to={user ? `/dashboard/${user.role}` : '/login'}
            className="relative inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202321] transition hover:border-[#315C49]/40 hover:text-[#315C49]"
            title="View Shortlist"
          >
            <Heart className="h-3.5 w-3.5 text-[#315C49]" />
            <span>Shortlist</span>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E8EFEA] px-1.5 text-[11px] font-bold text-[#315C49]">
              {favorites.length}
            </span>
          </Link>

          {!user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-full px-4 py-2 text-sm font-semibold text-[#202321] transition hover:bg-[#EFECE5]"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-full bg-[#315C49] px-5 py-2.5 text-sm font-semibold text-[#F8F7F4] transition hover:bg-[#264839]"
              >
                Register
              </Link>
            </div>
          ) : (
            <Link
              to={`/dashboard/${user.role}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#315C49] px-4 py-2 text-sm font-semibold text-[#F8F7F4] transition hover:bg-[#264839]"
            >
              <span>{user.name.split(' ')[0]}</span>
            </Link>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E0D5] bg-white text-[#202321] lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E5E0D5] bg-[#F8F7F4] px-4 py-5 lg:hidden">
          <div className="flex flex-col space-y-2">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#E8EFEA] font-semibold text-[#315C49]'
                      : 'text-[#202321] hover:bg-[#EFECE5]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>

          <div className="mt-4 flex gap-2 border-t border-[#E5E0D5] pt-4">
            {!user ? (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full border border-[#315C49] py-2.5 text-center text-sm font-semibold text-[#315C49]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full bg-[#315C49] py-2.5 text-center text-sm font-semibold text-[#F8F7F4]"
                >
                  Register
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                }}
                className="w-full rounded-full border border-red-200 bg-white py-2.5 text-sm font-semibold text-red-700"
              >
                Sign Out ({user.name})
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
