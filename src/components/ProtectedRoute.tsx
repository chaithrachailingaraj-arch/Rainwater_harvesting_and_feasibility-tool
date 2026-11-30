import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, isConfigured } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-slate-800 bg-[#0E1730] p-8">
          <div className="h-5 w-44 rounded bg-slate-800 mb-4" />
          <div className="h-4 w-72 rounded bg-slate-800/80 mb-6" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="h-24 rounded-lg bg-slate-800/60" />
            <div className="h-24 rounded-lg bg-slate-800/60" />
            <div className="h-24 rounded-lg bg-slate-800/60" />
          </div>
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-slate-800 bg-[#0E1730] p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-50">
            Account Authentication Required
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            This protected route requires Supabase Authentication to be configured via{' '}
            <code className="font-mono-tabular text-cyan-300">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono-tabular text-cyan-300">VITE_SUPABASE_ANON_KEY</code>.
          </p>
          <p className="text-sm leading-relaxed text-slate-400">
            While authentication environment variables are unconfigured, you can still use the
            public feasibility calculator with live historical rainfall lookup or manual rainfall
            entry.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/calculator"
              className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              Open Feasibility Calculator
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#132042] px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50"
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
