import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Building2, Lock, ShieldCheck } from 'lucide-react';
import { adminLogin, requestPhoneOtp, verifyPhoneOtp } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { isValidEmail, isValidIndianPhone } from '../utils/format';

type LoginMode = 'customer' | 'admin';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { pushToast } = useMarketplace();
  const [mode, setMode] = useState<LoginMode>('customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState<string | null>(null);

  const requestOtpMutation = useMutation({
    mutationFn: () => requestPhoneOtp({ purpose: 'login', name, email, phone }),
    onSuccess: () => {
      setOtpRequested(true);
      setAuthError(null);
    },
    onError: (error: Error) => setAuthError(error.message),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: () =>
      verifyPhoneOtp({ purpose: 'login', name, email, phone, otp }),
    onSuccess: ({ user, token }) => {
      login(user, token);
      pushToast({
        title: `Welcome back, ${user.name.split(' ')[0]}`,
        description: `Signed in to your ${user.role} account`,
        tone: 'success',
      });
      navigate(`/dashboard/${user.role}`);
    },
    onError: (error: Error) => setAuthError(error.message),
  });

  const adminMutation = useMutation({
    mutationFn: () => adminLogin(email, password),
    onSuccess: ({ user, token }) => {
      login(user, token);
      pushToast({ title: 'Administrator signed in', tone: 'success' });
      navigate('/dashboard/admin');
    },
    onError: (error: Error) => setAuthError(error.message),
  });

  const validateIdentity = () => {
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Enter your full name.';
    if (!isValidEmail(email)) nextErrors.email = 'Enter a valid email address.';
    if (!isValidIndianPhone(phone)) nextErrors.phone = 'Enter a valid Indian mobile number.';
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

  const handleAdminSignIn = (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    const nextErrors: Record<string, string> = {};
    if (!isValidEmail(email)) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your administrator password.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) adminMutation.mutate();
  };

  const changeMode = (nextMode: LoginMode) => {
    setMode(nextMode);
    setAuthError(null);
    setErrors({});
    setOtpRequested(false);
    setOtp('');
    setPassword('');
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6 lg:grid lg:grid-cols-12 lg:items-center lg:py-20">
      <div className="space-y-5 lg:col-span-5">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#315C49] text-white">
          <Building2 className="h-5 w-5" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[#202321]">
          {mode === 'admin' ? 'Administrator sign in' : 'Sign in to STAYNEST'}
        </h1>
        <p className="text-sm leading-relaxed text-[#5A5F5B]">
          {mode === 'admin'
            ? 'Administrator access is restricted to the account configured by the site owner.'
            : 'Sign in to save homes, arrange viewings, and manage your residential listings.'}
        </p>
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-5">
          <p className="text-xs font-bold tracking-wider text-[#315C49] uppercase">
            {mode === 'admin' ? 'Protected administrator access' : 'Phone verification'}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#5A5F5B]">
            {mode === 'admin'
              ? 'Admin credentials are stored on the server and are never available to customer accounts.'
              : 'Your name and email must match your account. A one-time code is sent to your registered mobile number.'}
          </p>
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="rounded-3xl border border-[#E5E0D5] bg-white p-6 shadow-sm sm:p-10">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#315C49]">
            <Lock className="h-3.5 w-3.5" />
            <span>{mode === 'admin' ? 'Server-verified admin credentials' : 'SMS one-time password'}</span>
          </div>

          {authError && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {authError}
            </div>
          )}

          {mode === 'customer' ? (
            <form
              onSubmit={otpRequested ? handleVerifyOtp : handleRequestOtp}
              className="mt-6 space-y-4"
              noValidate
            >
              <div>
                <label htmlFor="login-name" className="block text-xs font-semibold text-[#202321]">Full Name</label>
                <input
                  id="login-name"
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
                <label htmlFor="login-email" className="block text-xs font-semibold text-[#202321]">Email Address</label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={otpRequested}
                  className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none disabled:opacity-70"
                />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              </div>
              <div>
                <label htmlFor="login-phone" className="block text-xs font-semibold text-[#202321]">Mobile Number</label>
                <input
                  id="login-phone"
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

              {otpRequested && (
                <div>
                  <label htmlFor="login-otp" className="block text-xs font-semibold text-[#202321]">6-digit verification code</label>
                  <input
                    id="login-otp"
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
                    ? 'Verifying...'
                    : otpRequested
                      ? 'Verify code & Sign In'
                      : 'Send verification code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminSignIn} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="admin-email" className="block text-xs font-semibold text-[#202321]">Administrator Email</label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              </div>
              <div>
                <label htmlFor="admin-password" className="block text-xs font-semibold text-[#202321]">Administrator Password</label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E5E0D5] bg-[#F8F7F4] px-4 py-2.5 text-sm focus:border-[#315C49] focus:bg-white focus:outline-none"
                />
                {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
              </div>
              <button
                type="submit"
                disabled={adminMutation.isPending}
                className="w-full rounded-full bg-[#315C49] py-3.5 text-sm font-semibold text-white transition hover:bg-[#264839] disabled:opacity-50"
              >
                {adminMutation.isPending ? 'Signing in...' : 'Sign In as Administrator'}
              </button>
            </form>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0ECE3] pt-5 text-xs text-[#5A5F5B]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-4 w-4 text-[#315C49]" />
              Verified account access
            </span>
            {mode === 'customer' ? (
              <p>
                New to STAYNEST?{' '}
                <Link to="/register" className="font-semibold text-[#315C49] hover:underline">
                  Create an account
                </Link>
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => changeMode(mode === 'customer' ? 'admin' : 'customer')}
            className="mt-4 text-xs font-semibold text-[#315C49] hover:underline"
          >
            {mode === 'customer' ? 'Administrator sign-in' : 'Buyer or seller sign-in'}
          </button>
        </div>
      </div>
    </div>
  );
};
