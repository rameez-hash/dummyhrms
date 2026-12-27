'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useAuth } from './context/AuthContext';

const workspaceItems = [
  { title: 'Attendance', detail: 'Daily check-in and records', icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z' },
  { title: 'Leave', detail: 'Requests and balances', icon: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5' },
  { title: 'Payroll', detail: 'Payslips and salary', icon: 'M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
];

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [otpToken, setOtpToken] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const { login, verifyLoginOtp, resendLoginOtp, isAuthenticated, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, authLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(email, password);
      if (result.requiresOtp && result.otpToken) {
        setOtpToken(result.otpToken);
        setOtpCode('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpToken || otpCode.trim().length < 6) {
      setError('Enter the 6-digit code from your email');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await verifyLoginOtp(otpToken, otpCode.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpToken) return;
    setError('');
    setOtpSending(true);
    try {
      await resendLoginOtp(otpToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code');
    } finally {
      setOtpSending(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotLoading(true);
    try {
      await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      setForgotSent(true);
    } catch {
      setForgotSent(true);
    } finally {
      setForgotLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0c1210]" suppressHydrationWarning>
        <div className="w-9 h-9 border-[3px] border-emerald-500 border-t-transparent rounded-full animate-spin" suppressHydrationWarning />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#0c1210] px-3 py-3 sm:px-4 sm:py-4" suppressHydrationWarning>
      <div className="pointer-events-none absolute top-[-20%] left-[-10%] h-[50vh] w-[50vw] rounded-full bg-emerald-600/20 blur-[100px]" />
      <div className="pointer-events-none absolute right-[-10%] bottom-[-15%] h-[45vh] w-[45vw] rounded-full bg-teal-500/15 blur-[100px]" />
      <div className="pointer-events-none absolute top-1/2 left-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/10 blur-3xl" />

      <div className="relative flex w-full max-w-[920px] justify-center">
        <div className="flex w-full flex-col">
          <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-white shadow-[0_32px_64px_-16px_rgb(0,0,0,0.35)] sm:rounded-[1.75rem]">
            <div className="grid lg:grid-cols-[2fr_3fr]">
              <aside className="relative hidden overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-900 px-6 py-7 text-white sm:px-8 sm:py-8 lg:block lg:px-9 lg:py-9">
                <div className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full border border-white/15" />
                <div className="pointer-events-none absolute -bottom-20 -left-10 h-72 w-72 rounded-full bg-white/5 blur-2xl" />
                <div className="pointer-events-none absolute top-1/2 right-0 h-40 w-40 translate-x-1/3 -translate-y-1/2 rounded-full bg-teal-300/20 blur-3xl" />
                <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '24px 24px' }} />
                <div className="relative">
                  <div className="inline-flex rounded-2xl bg-white px-4 py-3 shadow-lg shadow-emerald-950/20">
                    <Image src="/logo-rename.png" alt="Dummy HRMS" width={240} height={56} className="h-8 w-auto object-contain sm:h-9" priority />
                  </div>
                  <p className="mt-5 inline-flex rounded-full bg-white/15 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-50 ring-1 ring-white/20">
                    Internal · Dummy HRMS
                  </p>
                  <h1 className="mt-3 max-w-[14ch] text-[1.9rem] font-medium leading-[1.15] tracking-tight text-white sm:text-[2.15rem]">
                    Team workspace
                  </h1>
                  <p className="mt-3 max-w-[32ch] text-sm font-light leading-relaxed text-emerald-50/80 sm:text-[15px]">
                    Authorized staff only. Sign in with your company email to open attendance, leave, and payroll.
                  </p>
                  <ul className="mt-5 space-y-2">
                    {workspaceItems.map((item) => (
                      <li key={item.title} className="flex items-center gap-3 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/15 backdrop-blur-sm">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
                          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                          </svg>
                        </span>
                        <span>
                          <span className="block text-[15px] font-medium text-white">{item.title}</span>
                          <span className="block text-xs font-light text-emerald-100/75">{item.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>

              <section className="flex flex-col justify-center bg-[#fafbfc] px-6 py-7 sm:px-8 sm:py-8 lg:px-10 lg:py-9">
                <div className="mx-auto w-full max-w-[380px]">
                  <div className="mb-5 flex justify-center lg:hidden">
                    <Image src="/logo-rename.png" alt="Dummy HRMS" width={180} height={48} className="h-8 w-auto object-contain" priority />
                  </div>
                  <p className="text-xs font-medium uppercase tracking-[0.18em] text-emerald-700">Employee sign-in</p>
                  <h2 className="mt-1.5 text-[1.9rem] font-medium tracking-tight text-neutral-900 sm:text-[2.15rem]">Dummy HRMS</h2>
                  <p className="mt-1.5 text-[15px] font-light text-neutral-500">
                    {otpToken ? 'Enter the dummy verification code 123456' : 'Admin: admin@bmddgital.com / admin123. User: roger@bmddgital.com / roger123'}
                  </p>

                  {error && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-snug text-red-600">
                      {error}
                    </div>
                  )}

                  {otpToken ? (
                  <form onSubmit={handleVerifyOtp} className="mt-6 space-y-3.5">
                    <div className="space-y-2">
                      <label className="block text-[15px] font-medium text-neutral-700">Verification code</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        required
                        className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-4 text-center text-[20px] tracking-[0.4em] text-neutral-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-[15px] font-medium text-white shadow-[0_10px_24px_rgb(5,150,105,0.35)] transition-all hover:from-emerald-700 hover:to-teal-700 disabled:cursor-not-allowed disabled:opacity-80"
                    >
                      {loading ? 'Verifying...' : 'Verify and sign in'}
                    </button>
                    <div className="flex items-center justify-between text-[13px]">
                      <button
                        type="button"
                        onClick={() => { setOtpToken(''); setOtpCode(''); setError(''); }}
                        className="font-medium text-neutral-500 hover:text-neutral-800"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={otpSending}
                        className="font-medium text-emerald-700 hover:text-emerald-800 disabled:opacity-60"
                      >
                        {otpSending ? 'Sending...' : 'Resend code'}
                      </button>
                    </div>
                  </form>
                  ) : (
                  <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
                    <div className="space-y-2">
                      <label className="block text-[15px] font-medium text-neutral-700">Email or Employee ID</label>
                      <div className="group flex h-12 items-center gap-3 rounded-xl border border-neutral-200 bg-white px-4 transition-all hover:border-neutral-300 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15">
                        <svg className="h-4 w-4 shrink-0 text-neutral-400 group-focus-within:text-emerald-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M22 7l-8.991 5.727a2 2 0 01-2.009 0L2 7" />
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                        </svg>
                        <input
                          type="text"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@bmddgital.com"
                          required
                          autoComplete="username"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-neutral-900 outline-none placeholder:text-neutral-400"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[15px] font-medium text-neutral-700">Password</label>
                      <div className="group flex h-12 items-center gap-3 rounded-xl border border-neutral-200 bg-white px-4 transition-all hover:border-neutral-300 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15">
                        <svg className="h-4 w-4 shrink-0 text-neutral-400 group-focus-within:text-emerald-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <rect x="3" y="11" width="18" height="11" rx="2" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7 11V7a5 5 0 0110 0v4" />
                        </svg>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          required
                          autoComplete="current-password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-neutral-900 outline-none placeholder:text-neutral-400"
                        />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="shrink-0 text-neutral-400 transition-colors hover:text-neutral-700" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                          {showPassword ? (
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3l18 18M10.5 10.677a3 3 0 004.243 4.243" />
                            </svg>
                          ) : (
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.062 12.348a1 1 0 010-.696 10.75 10.75 0 0119.876 0 1 1 0 010 .696 10.75 10.75 0 01-19.876 0" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-[15px] font-medium text-white shadow-[0_10px_24px_rgb(5,150,105,0.35)] transition-all hover:from-emerald-700 hover:to-teal-700 disabled:cursor-not-allowed disabled:opacity-80"
                    >
                      {loading ? 'Signing in...' : 'Sign in'}
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => { setShowForgot(true); setForgotEmail(''); setForgotSent(false); }}
                        className="text-[15px] font-medium text-emerald-700 transition-colors hover:text-emerald-800"
                      >
                        Forgot password?
                      </button>
                    </div>
                  </form>
                  )}
                </div>
              </section>
            </div>
          </div>
          <p className="mt-2.5 text-center text-[10px] font-light tracking-wide text-neutral-500 sm:text-[11px]">
            © {new Date().getFullYear()} Dummy HRMS · HR management system
          </p>
        </div>
      </div>

      {showForgot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setShowForgot(false)}>
          <div className="w-full max-w-[400px] overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-7 py-6">
              {forgotSent ? (
                <div className="py-4 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                    <svg className="h-7 w-7 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <h3 className="mb-2 text-lg font-semibold text-slate-900">Check Your Email</h3>
                  <p className="mb-6 text-sm text-slate-500">
                    If an account exists with this email, we&apos;ve sent a password reset link. Please check your inbox and spam folder.
                  </p>
                  <button onClick={() => setShowForgot(false)} className="h-10 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition-colors hover:bg-emerald-700">
                    Got it
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold text-slate-900">Forgot Password?</h3>
                    <p className="mt-1 text-[13px] text-slate-500">Enter your email address and we&apos;ll send you a link to reset your password.</p>
                  </div>
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-slate-700">Email Address</label>
                      <input
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="admin@bmddgital.com"
                        required
                        autoFocus
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                    <div className="flex gap-3">
                      <button type="button" onClick={() => setShowForgot(false)} className="h-10 flex-1 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">
                        Cancel
                      </button>
                      <button type="submit" disabled={forgotLoading} className="flex h-10 flex-1 items-center justify-center rounded-xl bg-emerald-600 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60">
                        {forgotLoading ? 'Sending...' : 'Send Reset Link'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
