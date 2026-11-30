import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login');
    } finally {
      setSigningOut(false);
    }
  };

  const navItems = [
    { label: 'Overview', to: '/' },
    { label: 'About', to: '/about' },
    { label: 'Calculator', to: '/calculator' },
    { label: 'Dashboard', to: '/dashboard' },
    { label: 'Maintenance', to: '/maintenance' },
    { label: 'Profile', to: '/profile' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#060B18] text-slate-100">
      {/* Top Bar (3-zone contract: Wordmark — Nav Links — Primary Action) */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-800/80 bg-[#060B18] shadow-sm shadow-black/30">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            Rainwise
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center md:gap-5 lg:gap-7 text-sm font-medium text-slate-300">
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : !item.to.includes('#') && location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-cyan-300 ${
                    active ? 'text-cyan-300 underline decoration-cyan-400/70 underline-offset-8' : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="hidden md:inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-400/60 hover:text-cyan-200 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {signingOut ? 'Signing out...' : 'Sign Out'}
              </button>
            ) : (
              <Link
                to="/login"
                className="hidden md:inline-flex items-center justify-center rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}

            <button
              type="button"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-[#0E1730] text-slate-200"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-800/80 bg-[#091124] px-5 py-4 space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-200 hover:bg-slate-800/60"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-slate-800/80">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleSignOut();
                  }}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#0E1730] px-4 text-sm font-semibold text-slate-100"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-cyan-500 px-4 text-sm font-semibold text-slate-950"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-slate-800/80 bg-[#060B18] py-8">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-semibold text-slate-200">Rainwise</span>
            <span aria-hidden="true">·</span>
            <span>Rainwater Harvesting Feasibility &amp; Awareness Tool</span>
            <span aria-hidden="true">·</span>
            <span>Historical precipitation data via Open-Meteo ERA5 Archive</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/about" className="hover:text-cyan-300 transition-colors whitespace-nowrap">
              About
            </Link>
            <Link to="/calculator" className="hover:text-cyan-300 transition-colors whitespace-nowrap">
              Calculator
            </Link>
            <Link to="/maintenance" className="hover:text-cyan-300 transition-colors whitespace-nowrap">
              Maintenance Schedule
            </Link>
            <Link to="/#methods" className="hover:text-cyan-300 transition-colors whitespace-nowrap">
              Harvesting Guide
            </Link>
            <Link to="/profile" className="hover:text-cyan-300 transition-colors whitespace-nowrap">
              Profile
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
