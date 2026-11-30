'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { authStore } from '@/lib/authStore';
import { rateLimiter, sanitizeInput } from '@/lib/security/rateLimiter';
import { AuthUser } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { PrepHubLogo } from '@/components/brand/PrepHubLogo';
import { LoginReceptionIllustration } from './LoginReceptionIllustration';
import { GoogleIcon } from './SocialIcons';

export const LoginView: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || '/courses';
  const isSafeRelativePath = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//');
  const redirectTarget =
    isSafeRelativePath &&
    !rawRedirect.startsWith('/admin') &&
    !rawRedirect.startsWith('/question-bank')
      ? rawRedirect
      : '/courses';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [activeUser, setActiveUser] = useState<AuthUser | null>(null);
  const rightPanelRef = useRef<HTMLDivElement>(null);

  // Forward mouse wheel scrolling from the stable left side to the right scrollable login card
  const handleLeftWheel = (e: React.WheelEvent) => {
    if (rightPanelRef.current) {
      rightPanelRef.current.scrollTop += e.deltaY;
    }
  };

  useEffect(() => {
    setIsMounted(true);
    setActiveUser(authStore.getCurrentUser());
    const unsubscribe = authStore.subscribe(() => {
      setActiveUser(authStore.getCurrentUser());
    });

    const errorParam = searchParams.get('error');
    if (errorParam === 'oauth_failed') {
      setErrorMessage('Social authentication was canceled or could not be completed. Please try again.');
    }

    return () => unsubscribe();
  }, [searchParams]);

  // Check if current email input is valid format
  const isEmailValid = Boolean(email && email.includes('@') && email.includes('.'));

  // Standard Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const sanitizedEmail = sanitizeInput(email).toLowerCase();
    const lockout = rateLimiter.isLockedOut(sanitizedEmail);
    if (lockout.locked) {
      setErrorMessage(`Too many failed attempts. Please wait ${lockout.remainingSeconds}s before trying again.`);
      return;
    }

    setIsLoading(true);
    await new Promise((resolve) => setTimeout(resolve, 350));

    const result = authStore.isSupabaseActive()
      ? await authStore.loginWithSupabase(sanitizedEmail, password)
      : authStore.login(sanitizedEmail, password);

    if (!result.success) {
      const lockStatus = rateLimiter.recordFailedAttempt(sanitizedEmail);
      if (lockStatus.locked) {
        setErrorMessage(`Too many failed attempts. Login temporarily locked for ${lockStatus.remainingSeconds}s.`);
      } else {
        setErrorMessage(result.error || 'Authentication failed. Please verify your credentials.');
      }
      setIsLoading(false);
      return;
    }

    rateLimiter.resetAttempts(sanitizedEmail);
    setSuccessMessage(`Welcome back, ${result.user?.name}!`);
    setIsLoading(false);

    // Main Login always lands in the Mock Test section (/courses or safe non-admin redirect), never Question Bank
    setTimeout(() => {
      router.push(redirectTarget);
    }, 500);
  };

  // Google OAuth Sign-In (Student Mock Test access only; never logs into Admin Question Bank)
  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsGoogleLoading(true);

    const result = await authStore.loginWithOAuth('google', redirectTarget);

    if (!result.success) {
      setErrorMessage(result.error || 'Failed to authenticate with Google.');
      setIsGoogleLoading(false);
    }
  };

  if (!isMounted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-[#E14D45] animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen lg:max-h-screen bg-transparent flex flex-col font-sans text-slate-900 selection:bg-[#E14D45]/15 selection:text-[#E14D45] lg:overflow-hidden">
      {/* Top Navigation Bar with Logo */}
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between shrink-0 z-20">
        <PrepHubLogo />

        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600">
          <span>Need help?</span>
          <Link
            href="/about"
            className="font-medium text-[#E14D45] hover:text-[#CC3F37] underline underline-offset-4"
          >
            About PrepHub
          </Link>
        </div>
      </header>

      {/* Main Split Screen Content */}
      <main className="flex-1 min-h-0 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-3 sm:pb-4 flex flex-col lg:flex-row items-center gap-8 lg:gap-12 overflow-hidden">
        {/* ============================================================== */}
        {/* LEFT COLUMN: Reception Desk Illustration (Stable & Enlarged)   */}
        {/* ============================================================== */}
        <div
          onWheel={handleLeftWheel}
          className="hidden lg:flex lg:w-1/2 flex-col items-center justify-center space-y-6 shrink-0 h-full select-none pr-2 xl:pr-6"
        >
          <div className="w-full max-w-[540px] xl:max-w-[620px] drop-shadow-sm transition-transform duration-300 hover:scale-[1.01]">
            <LoginReceptionIllustration className="w-full" />
          </div>

          <div className="text-center space-y-1.5 max-w-md">
            <p className="text-xs font-bold tracking-wider text-slate-700 uppercase">
              Welcome to PrepHub Platform
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Official examination arena, syllabus mock tests, and timed assessment system.
            </p>
          </div>
        </div>

        {/* ============================================================== */}
        {/* RIGHT COLUMN: Independently Scrollable Log In Panel            */}
        {/* ============================================================== */}
        <div
          ref={rightPanelRef}
          className="w-full lg:w-1/2 h-full max-h-full overflow-y-auto overflow-x-hidden py-3 lg:py-6 px-1 sm:px-3 flex flex-col items-center justify-start [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.45)_transparent] hover:[scrollbar-color:rgba(148,163,184,0.75)_transparent]"
        >
          <div className="w-full max-w-lg space-y-6 sm:space-y-7 bg-white/95 backdrop-blur-md rounded-3xl p-7 sm:p-10 border border-slate-200/80 shadow-xl shadow-slate-900/5 my-auto">
            {/* Header: Welcome Back :) + Subtitle with Bell emoji */}
            <div className="space-y-2.5 pt-2 sm:pt-4 pb-1 sm:pb-2">
              <h1 className="text-3xl sm:text-[40px] font-extrabold text-slate-900 tracking-tight leading-tight">
                Welcome Back :)
              </h1>
              <p className="text-sm sm:text-base text-slate-500 leading-relaxed pt-1">
                To keep connected with us please login with your personal information by email address
                and password <span aria-hidden="true">🔔</span>
              </p>
            </div>

            {/* Active Session Notice (Shown if user is already signed in, without forcing auto-redirect) */}
            {activeUser && (
              <div className="p-3 rounded-2xl bg-amber-50/90 border border-amber-200/90 text-amber-900 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">
                    Signed in as <strong className="font-semibold">{activeUser.name}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href="/courses"
                    className="font-bold text-[#E14D45] hover:text-[#CC3F37] underline text-[11px]"
                  >
                    Continue to Mock Tests &rarr;
                  </Link>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      authStore.logout();
                      setActiveUser(null);
                    }}
                    className="text-slate-500 hover:text-slate-800 text-[11px] underline cursor-pointer"
                  >
                    Log out
                  </button>
                </div>
              </div>
            )}

            {/* Feedback Alerts */}
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="leading-relaxed">{errorMessage}</div>
              </div>
            )}

            {successMessage && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <div className="font-medium">{successMessage}</div>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Boxed Input Container for Email & Password */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 divide-y divide-slate-200/80 overflow-hidden shadow-2xs">
                {/* 1. Email Address Field */}
                <div className="p-3 sm:p-4 space-y-1 bg-white focus-within:bg-white transition-colors">
                  <label
                    htmlFor="email-address"
                    className="block text-[11px] font-medium text-slate-400 select-none"
                  >
                    Email Address
                  </label>
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-slate-400 shrink-0" strokeWidth={1.5} />
                    <input
                      id="email-address"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Justin@ghostlamp.io"
                      className="w-full bg-transparent text-sm sm:text-base font-medium text-slate-800 placeholder:text-slate-300 focus:outline-none"
                    />
                    {isEmailValid && (
                      <CheckCircle2
                        className="w-5 h-5 text-emerald-500 shrink-0"
                        strokeWidth={2.25}
                        aria-label="Valid email format"
                      />
                    )}
                  </div>
                </div>

                {/* 2. Password Field */}
                <div className="p-3 sm:p-4 space-y-1 bg-white focus-within:bg-white transition-colors">
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-medium text-slate-400 select-none"
                  >
                    Password
                  </label>
                  <div className="flex items-center gap-3">
                    <Lock className="w-5 h-5 text-slate-400 shrink-0" strokeWidth={1.5} />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-transparent text-sm sm:text-base font-medium text-slate-800 placeholder:text-slate-300 focus:outline-none tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-slate-400 hover:text-slate-600 focus:outline-none shrink-0 cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={1.75} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Remember Me & Forget Password Row */}
              <div className="flex items-center justify-between text-xs pt-1 select-none">
                <button
                  type="button"
                  onClick={() => setRememberMe(!rememberMe)}
                  className="flex items-center gap-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      rememberMe ? 'bg-emerald-500 text-white' : 'border border-slate-300 bg-white'
                    }`}
                  >
                    {rememberMe && (
                      <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 stroke-white stroke-[2.5]">
                        <polyline points="3 8 6.5 11.5 13 5" />
                      </svg>
                    )}
                  </div>
                  <span className="font-medium text-slate-700">Remember Me</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="font-medium text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  Forget Password?
                </button>
              </div>

              {/* Action Buttons: Login Now + Create Account */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-3">
                {/* Primary Button: Login Now (Pill styled with PrepHub theme) */}
                <button
                  type="submit"
                  disabled={isLoading || isGoogleLoading}
                  className="w-full sm:w-auto sm:flex-1 py-3 px-8 rounded-full bg-[#E14D45] hover:bg-[#CC3F37] active:scale-[0.98] text-white font-bold text-sm shadow-md shadow-[#E14D45]/20 transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Logging in...</span>
                    </>
                  ) : (
                    <span>Login Now</span>
                  )}
                </button>

                {/* Secondary Button: Create Account (Pill styled) */}
                <Link
                  href="/register"
                  className="w-full sm:w-auto sm:flex-1 py-3 px-8 rounded-full bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 hover:text-slate-900 border border-slate-200/90 font-bold text-sm text-center shadow-2xs transition-all cursor-pointer"
                >
                  Create Account
                </Link>
              </div>
            </form>

            {/* Google Sign-In Section */}
            <div className="space-y-4 pt-2">
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200/80 w-full" />
                <span className="bg-white px-3 text-xs text-slate-400 font-medium whitespace-nowrap">
                  Or continue with
                </span>
                <div className="border-t border-slate-200/80 w-full" />
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isGoogleLoading || isLoading}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 hover:border-slate-300 shadow-2xs flex items-center justify-center gap-2.5 transition-all text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
                  title="Sign in with Google"
                  aria-label="Sign in with Google"
                >
                  {isGoogleLoading ? (
                    <Loader2 className="w-4 h-4 text-slate-500 animate-spin" />
                  ) : (
                    <GoogleIcon className="w-4 h-4" />
                  )}
                  <span>Continue with Google</span>
                </button>
              </div>

              {/* Quick Preset Chips for Easy Testing */}
              <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                <span className="text-slate-400 font-mono">Demo:</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('alex.rivera@prephub.edu');
                    setPassword('password123');
                  }}
                  className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  Student Demo
                </button>
              </div>
            </div>
          </div>

          {/* Clean Copyright Footnote inside the scrollable login column */}
          <div className="py-2.5 text-center text-xs text-slate-400 select-none shrink-0">
            &copy; 2026 PrepHub Platform &bull; Secure Authentication Portal
          </div>
        </div>
      </main>

      {/* Forgot Password Modal */}
      <Modal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        title="Password Recovery Notice"
        maxWidth="md"
      >
        <div className="space-y-4 text-xs text-slate-600">
          <p className="leading-relaxed">
            In this local frontend prototype, accounts are stored in your browser session.
          </p>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
            <span className="font-semibold text-slate-800 block">Default Demo Passwords:</span>
            <p className="font-mono text-slate-700">password123</p>
            <p className="text-[11px] text-slate-500">
              Valid for <span className="font-medium text-slate-700">alex.rivera@prephub.edu</span> (Student) and{' '}
              <span className="font-medium text-slate-700">sarah.jenkins@prephub.edu</span> (Educator).
            </p>
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="px-4 py-2 rounded-lg bg-[#E14D45] text-white font-medium text-xs hover:bg-[#CC3F37] transition-colors"
            >
              Understood
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
