import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { requestPhoneOtp, verifyPhoneOtp } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { isValidEmail, isValidIndianPhone } from '../utils/format';

type CustomerRole = 'buyer' | 'seller';

export const RegistrationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'seller' ? 'seller' : 'buyer';
  const navigate = useNavigate();
  const { login } = useAuth();
  const { pushToast } = useMarketplace();

  const [role, setRole] = useState<CustomerRole>(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [otp, setOtp] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState<string | null>(null);

  const requestOtpMutation = useMutation({
    mutationFn: () =>
      requestPhoneOtp({ purpose: 'register', name, email, phone, role, city }),
    onSuccess: () => {
      setOtpRequested(true);
      setAuthError(null);
    },
    onError: (error: Error) => setAuthError(error.message),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: () =>
      verifyPhoneOtp({ purpose: 'register', name, email, phone, role, city, otp }),
    onSuccess: ({ user, token }) => {
      login(user, token);
      pushToast({
        title: 'Account verified',
        description: `Welcome to STAYNEST, ${user.name}!`,
        tone: 'success',
      });
      navigate(`/dashboard/${user.role}`);
    },
    onError: (error: Error) => setAuthError(error.message),
  });

  const validateIdentity = () => {
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Full name must be at least 2 characters.';
    if (!isValidEmail(email)) nextErrors.email = 'Please enter a valid email address.';
    if (!isValidIndianPhone(phone)) nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleRequestOtp = (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    if (validateIdentity()) requestOtpMutation.mutate();
  };

  const handleVerifyOtp = (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    if (!/^\d{6}$/.test(otp)) {
      setErrors({ otp: 'Enter the 6-digit code sent to your mobile.' });
      return;
    }
    setErrors({});
    verifyOtpMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
      <div className="rounded-3xl border border-[#E5E0D5] bg-white p-6 shadow-sm sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8EFEA] text-[#315C49]">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#202321]">Create Your STAYNEST Account</h1>
            <p className="text-xs text-[#5A5F5B]">
              Join as a homebuyer or residential property owner.
            </p>
          </div>
        </div>

        {authError && (
          <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {authError}
          </div>
        )}

        <form
          onSubmit={otpRequested ? handleVerifyOtp : handleRequestOtp}
          className="mt-8 space-y-5"
          noValidate
        >
          <div>
            <label className="block text-xs font-semibold text-[#202321]">
              I am registering as
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {([
                { key: 'buyer', label: 'Buyer' },
                { key: 'seller', label: 'Seller / Owner' },
              ] as { key: CustomerRole; label: string }[]).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  disabled={otpRequested}
                  onClick={() => setRole(item.key)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition disabled:opacity-70 ${
                    role === item.key
                      ? 'border-[#315C49] bg-[#315C49] text-white'
                      : 'border-[#E5E0D5] bg-[#F8F7F4] text-[#202321]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="register-name" className="block text-xs font-semibold text-[#202321]">Full Name</label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={otpRequested}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none disabled:opacity-70"
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="register-email" className="block text-xs font-semibold text-[#202321]">Email Address</label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={otpRequested}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none disabled:opacity-70"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="register-phone" className="block text-xs font-semibold text-[#202321]">Mobile Number (India)</label>
              <input
                id="register-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                disabled={otpRequested}
                placeholder="+91 98201 44510"
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none disabled:opacity-70"
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="register-city" className="block text-xs font-semibold text-[#202321]">Primary City</label>
              <select
                id="register-city"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                disabled={otpRequested}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-3.5 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none disabled:opacity-70"
              >
                {['Mumbai', 'Bengaluru', 'New Delhi', 'Goa', 'Hyderabad', 'Pune'].map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>

          {otpRequested && (
            <div>
              <label htmlFor="register-otp" className="block text-xs font-semibold text-[#202321]">6-digit verification code</label>
              <input
                id="register-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm tracking-[0.3em] focus:border-[#315C49] focus:bg-white focus:outline-none"
              />
              {errors.otp && <p className="mt-1 text-xs text-red-600">{errors.otp}</p>}
              <button
                type="button"
                onClick={() => requestOtpMutation.mutate()}
                disabled={requestOtpMutation.isPending}
                className="mt-2 text-xs font-semibold text-[#315C49] hover:underline disabled:opacity-60"
              >
                {requestOtpMutation.isPending ? 'Sending code...' : 'Resend code'}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={requestOtpMutation.isPending || verifyOtpMutation.isPending}
            className="w-full rounded-full bg-[#315C49] py-3.5 text-sm font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
          >
            {requestOtpMutation.isPending
              ? 'Sending code...'
              : verifyOtpMutation.isPending
                ? 'Verifying code...'
                : otpRequested
                  ? 'Verify code & Create Account'
                  : 'Send verification code'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[#F0ECE3] pt-5 text-xs text-[#5A5F5B]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-4 w-4 text-[#315C49]" />
            Mobile number verification required
          </span>
          <p>
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#315C49] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
