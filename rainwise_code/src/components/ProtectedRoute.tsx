import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, isConfigured } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] p-8">
          <div className="h-5 w-44 rounded bg-[var(--rw-skeleton)] mb-4" />
          <div className="h-4 w-72 rounded bg-[var(--rw-skeleton)] mb-6" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="h-24 rounded-lg bg-[var(--rw-skeleton)]" />
            <div className="h-24 rounded-lg bg-[var(--rw-skeleton)]" />
            <div className="h-24 rounded-lg bg-[var(--rw-skeleton)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-[var(--rw-text)]">
            Account Authentication Required
          </h1>
          <p className="text-sm leading-relaxed text-[var(--rw-text-body)]">
            This protected route requires Supabase Authentication to be configured via{' '}
            <code className="font-mono-tabular text-[var(--rw-accent-soft)]">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono-tabular text-[var(--rw-accent-soft)]">VITE_SUPABASE_ANON_KEY</code>.
          </p>
          <p className="text-sm leading-relaxed text-[var(--rw-text-muted)]">
            While authentication environment variables are unconfigured, you can still use the
            public feasibility calculator with live historical rainfall lookup or manual rainfall
            entry.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/calculator"
              className="inline-flex items-center justify-center rounded-lg bg-[var(--rw-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)]"
            >
              Open Feasibility Calculator
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-5 py-2.5 text-sm font-medium text-[var(--rw-text)] transition-colors hover:border-[var(--rw-accent)]"
            >
              View Sign-In Setup
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
