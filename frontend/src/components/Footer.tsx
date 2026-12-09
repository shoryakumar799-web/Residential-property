import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import { isValidEmail } from '../utils/format';

export const Footer: React.FC = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setSubscribed(true);
    setEmail('');
  };

  return (
    <footer className="border-t border-[#E5E0D5] bg-[#1C211E] text-[#F8F7F4]">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#315C49] text-[#F8F7F4]">
                <Building2 className="h-5 w-5" strokeWidth={1.8} />
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-[0.14em] text-[#F8F7F4]">
                  STAYNEST
                </span>
                <span className="block text-[10px] tracking-[0.2em] text-[#A8B0AA] uppercase">
                  Residential Marketplace
                </span>
              </div>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-[#B8BEB9]">
              India’s design-led residential marketplace built on transparent RERA verification, architectural curation, and calm, private property closings.
            </p>
            <div className="space-y-2 text-xs text-[#B8BEB9]">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#73A98E]" />
                Maker Maxity, Bandra Kurla Complex, Mumbai 400051
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#73A98E]" />
                +91 22 4890 3100 (Concierge Desk)
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#73A98E]" />
                concierge@staynest.in
              </p>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-4">
            <div>
              <h4 className="text-xs font-semibold tracking-widest text-[#73A98E] uppercase">
                Explore
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#D5DAD6]">
                <li>
                  <Link to="/buy" className="hover:text-white transition">
                    Buy Properties
                  </Link>
                </li>
                <li>
                  <Link to="/search" className="hover:text-white transition">
                    Advanced Search
                  </Link>
                </li>
                <li>
                  <Link to="/map" className="hover:text-white transition">
                    Map Discovery
                  </Link>
                </li>
                <li>
                  <Link to="/search?category=Penthouse" className="hover:text-white transition">
                    Penthouses
                  </Link>
                </li>
                <li>
                  <Link to="/search?category=Villa" className="hover:text-white transition">
                    Courtyard Villas
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold tracking-widest text-[#73A98E] uppercase">
                Cities
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#D5DAD6]">
                {['Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'].map((city) => (
                  <li key={city}>
                    <Link
                      to={`/search?city=${encodeURIComponent(city)}`}
                      className="hover:text-white transition"
                    >
                      {city}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold tracking-widest text-[#73A98E] uppercase">
                Platform
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#D5DAD6]">
                <li>
                  <Link to="/about" className="hover:text-white transition">
                    About STAYNEST
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-white transition">
                    Contact Advisory
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white transition">
                    Member Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-white transition">
                    List Your Home
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <h4 className="text-sm font-semibold text-white">
                The Weekly Residence Dispatch
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-[#B8BEB9]">
                Receive off-market courtyard villas, RERA-verified launches, and architectural guides every Sunday.
              </p>

              {subscribed ? (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#315C49]/40 px-4 py-3 text-xs font-medium text-[#CFE8DA]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Subscribed! Watch your inbox for Sunday’s edition.
                </div>
              ) : (
                <form onSubmit={handleSubscribe} className="mt-4 space-y-2" noValidate>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      aria-label="Email address for dispatch"
                      className="w-full rounded-full border border-white/15 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-[#9AA29C] focus:border-[#73A98E] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Subscribe"
                      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#315C49] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3F745D]"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                  {error && <p className="text-xs text-red-300">{error}</p>}
                </form>
              )}
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-[#9AA29C] sm:flex-row">
          <p>© {new Date().getFullYear()} STAYNEST Residential Marketplace. All rights reserved.</p>
          <p>Sample fixtures shown in isolated frontend mode • Prices in Indian Rupees (INR)</p>
        </div>
      </div>
    </footer>
  );
};
