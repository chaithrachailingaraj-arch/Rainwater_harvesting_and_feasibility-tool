import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

function SupabaseSetupBanner() {
  const { t } = useLanguage();
  return (
    <div className="rounded-xl border border-[var(--rw-warn-border)] bg-[var(--rw-warn-bg)] p-4 text-xs leading-relaxed text-[var(--rw-warn-text)] space-y-2">
      <p className="font-semibold">{t.auth.supabaseMissingTitle}</p>
      <p>
        {t.auth.supabaseMissingBody1} <code className="font-mono-tabular">VITE_SUPABASE_URL</code> &amp;{' '}
        <code className="font-mono-tabular">VITE_SUPABASE_ANON_KEY</code> {t.auth.supabaseMissingBody2}{' '}
        <Link to="/calculator" className="font-semibold text-[var(--rw-accent-soft)] underline">
          {t.auth.supabaseMissingLink}
        </Link>{' '}
        {t.auth.supabaseMissingBody3}
      </p>
    </div>
  );
}

export function LoginPage() {
  const { signIn, isConfigured } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/calculator';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(t.auth.errMissingCreds);
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-5 py-14 sm:px-8">
      <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-[var(--rw-text)]">{t.auth.loginTitle}</h1>
          <p className="text-xs text-[var(--rw-text-muted)]">
            {t.auth.loginSubtitle}
          </p>
        </div>

        {!isConfigured && <SupabaseSetupBanner />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.emailLabel}</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.passwordLabel}</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.auth.passwordPlaceholder}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full rounded-lg bg-[var(--rw-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] disabled:opacity-50"
          >
            {submitting ? t.auth.signingInBtn : t.auth.signInBtn}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rw-border)] pt-4 text-xs text-[var(--rw-text-muted)]">
          <Link to="/forgot-password" className="text-[var(--rw-accent-soft)] hover:underline">
            {t.auth.forgotPasswordLink}
          </Link>
          <span>
            {t.auth.newToRainwise}{' '}
            <Link to="/register" className="font-semibold text-[var(--rw-secondary-soft)] hover:underline">
              {t.auth.createAccountLink}
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { signUp, isConfigured } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmationNotice, setConfirmationNotice] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConfirmationNotice('');

    if (fullName.trim().length < 2) {
      setError(t.auth.errNameShort);
      return;
    }
    if (password.length < 8) {
      setError(t.auth.errPasswordShort);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.auth.errPasswordMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const { needsEmailConfirmation } = await signUp(fullName, email, password);
      if (needsEmailConfirmation) {
        setConfirmationNotice(t.auth.confirmEmailNotice);
      } else {
        navigate('/calculator', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please verify your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-5 py-14 sm:px-8">
      <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-[var(--rw-text)]">{t.auth.registerTitle}</h1>
          <p className="text-xs text-[var(--rw-text-muted)]">
            {t.auth.registerSubtitle}
          </p>
        </div>

        {!isConfigured && <SupabaseSetupBanner />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.fullNameLabel}</span>
            <input
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.emailLabel}</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.passwordMinLabel}</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.auth.passwordMinPlaceholder}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.confirmPasswordLabel}</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t.auth.confirmPasswordPlaceholder}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
              {error}
            </div>
          )}

          {confirmationNotice && (
            <div className="rounded-lg border border-[var(--rw-ok-border)] bg-[var(--rw-ok-bg)] px-3 py-2 text-xs text-[var(--rw-ok-text)]">
              {confirmationNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full rounded-lg bg-[var(--rw-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] disabled:opacity-50"
          >
            {submitting ? t.auth.creatingAccountBtn : t.auth.createAccountBtn}
          </button>
        </form>

        <p className="border-t border-[var(--rw-border)] pt-4 text-center text-xs text-[var(--rw-text-muted)]">
          {t.auth.alreadyAccount}{' '}
          <Link to="/login" className="font-semibold text-[var(--rw-accent-soft)] hover:underline">
            {t.auth.signInLink}
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { requestPasswordReset, isConfigured } = useAuth();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSent(false);
    if (!email.trim()) {
      setError(t.auth.errMissingCreds);
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-5 py-14 sm:px-8">
      <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-[var(--rw-text)]">{t.auth.forgotTitle}</h1>
          <p className="text-xs text-[var(--rw-text-muted)]">
            {t.auth.forgotSubtitle}
          </p>
        </div>

        {!isConfigured && <SupabaseSetupBanner />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.emailLabel}</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
              {error}
            </div>
          )}
          {sent && (
            <div className="rounded-lg border border-[var(--rw-ok-border)] bg-[var(--rw-ok-bg)] px-3 py-2 text-xs text-[var(--rw-ok-text)]">
              {t.auth.recoverySentNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full rounded-lg bg-[var(--rw-secondary)] px-4 py-2.5 text-sm font-semibold text-[var(--rw-secondary-ink)] transition-colors hover:bg-[var(--rw-secondary-hover)] disabled:opacity-50"
          >
            {submitting ? t.auth.sendingLinkBtn : t.auth.sendRecoveryBtn}
          </button>
        </form>

        <p className="border-t border-[var(--rw-border)] pt-4 text-center text-xs text-[var(--rw-text-muted)]">
          <Link to="/login" className="text-[var(--rw-accent-soft)] hover:underline">
            {t.auth.backToSignIn}
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const { updatePassword, isConfigured } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError(t.auth.errPasswordShort);
      return;
    }
    if (newPassword !== confirm) {
      setError(t.auth.errPasswordMismatch);
      return;
    }
    setSubmitting(true);
    try {
      await updatePassword(newPassword);
      setDone(true);
      setTimeout(() => navigate('/calculator', { replace: true }), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-5 py-14 sm:px-8">
      <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-[var(--rw-text)]">{t.auth.resetTitle}</h1>
          <p className="text-xs text-[var(--rw-text-muted)]">
            {t.auth.resetSubtitle}
          </p>
        </div>

        {!isConfigured && <SupabaseSetupBanner />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.newPasswordLabel}</span>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.auth.confirmNewPasswordLabel}</span>
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3.5 py-2.5 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
              {error}
            </div>
          )}
          {done && (
            <div className="rounded-lg border border-[var(--rw-ok-border)] bg-[var(--rw-ok-bg)] px-3 py-2 text-xs text-[var(--rw-ok-text)]">
              {t.auth.passwordUpdatedNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full rounded-lg bg-[var(--rw-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--rw-accent-ink)] hover:bg-[var(--rw-accent-hover)] disabled:opacity-50"
          >
            {submitting ? t.auth.updatingBtn : t.auth.updatePasswordBtn}
          </button>
        </form>
      </div>
    </div>
  );
}
