import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Globe, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LANGUAGE_OPTIONS, type SupportedLanguage } from '../lib/i18n';
import { LiveVoiceAssistant } from './LiveVoiceAssistant';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const { language, setLanguage, t } = useLanguage();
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
    { label: t.nav.overview, to: '/' },
    { label: t.nav.about, to: '/about' },
    { label: t.nav.calculator, to: '/calculator' },
    { label: t.nav.maintenance, to: '/maintenance' },
    { label: t.nav.profile, to: '/profile' },
    { label: t.nav.contact, to: '/contact' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--rw-canvas)] text-[var(--rw-text)]">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)]">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 lg:gap-8 px-5 py-3.5 sm:px-8">
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-tight text-[var(--rw-text)] whitespace-nowrap shrink-0"
          >
            Rainwise
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center md:gap-4 lg:gap-6 text-[13px] lg:text-sm font-medium text-[var(--rw-text-body)]"
          >
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : !item.to.includes('#') && location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[var(--rw-accent-soft)] ${
                    active
                      ? 'text-[var(--rw-accent-soft)] font-semibold underline decoration-[var(--rw-accent)] underline-offset-8'
                      : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-2.5 py-1.5">
              <Globe className="h-3.5 w-3.5 text-[var(--rw-accent-soft)] shrink-0" aria-hidden="true" />
              <select
                aria-label={t.nav.languageLabel}
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="bg-transparent text-xs font-medium text-[var(--rw-text)] focus:outline-none cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option
                    key={opt.code}
                    value={opt.code}
                    className="bg-[var(--rw-surface)] text-[var(--rw-text)]"
                  >
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="hidden md:inline-flex items-center justify-center rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface)] px-4 py-2 text-xs font-semibold text-[var(--rw-text)] transition-colors hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {signingOut ? t.nav.signingOut : t.nav.signOut}
              </button>
            ) : (
              <Link
                to="/login"
                className="hidden md:inline-flex items-center justify-center rounded-lg bg-[var(--rw-accent)] px-4 py-2 text-xs font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap shrink-0"
              >
                {t.nav.signIn}
              </Link>
            )}

            <button
              type="button"
              aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] text-[var(--rw-text)]"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-[var(--rw-border)] bg-[var(--rw-surface)] px-5 py-4 space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rw-text-body)] hover:bg-[var(--rw-surface-sub)] hover:text-[var(--rw-text)]"
              >
                {item.label}
              </Link>
            ))}

            <div className="flex items-center justify-between rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] px-3 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--rw-text-body)]">
                <Globe className="h-4 w-4 text-[var(--rw-accent-soft)]" aria-hidden="true" />
                {t.nav.languageLabel}
              </span>
              <select
                aria-label={t.nav.languageLabel}
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="rounded-md border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2.5 py-1.5 text-xs font-medium text-[var(--rw-text)]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-[var(--rw-border)]">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleSignOut();
                  }}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-4 text-sm font-semibold text-[var(--rw-text)]"
                >
                  {t.nav.signOut}
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[var(--rw-accent)] px-4 text-sm font-semibold text-[var(--rw-accent-ink)]"
                >
                  {t.nav.signIn}
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-[var(--rw-border)] bg-[var(--rw-surface)] py-8">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 text-xs text-[var(--rw-text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-semibold text-[var(--rw-text)]">Rainwise</span>
            <span aria-hidden="true">·</span>
            <span>{t.footer.tagline}</span>
            <span aria-hidden="true">·</span>
            <span>{t.footer.archiveCredit}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/about" className="hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap">
              {t.nav.about}
            </Link>
            <Link to="/calculator" className="hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap">
              {t.nav.calculator}
            </Link>
            <Link to="/maintenance" className="hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap">
              {t.footer.maintenanceSchedule}
            </Link>
            <Link to="/#methods" className="hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap">
              {t.footer.harvestingGuide}
            </Link>
            <Link to="/contact" className="hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap">
              {t.footer.contactUs}
            </Link>
            <Link to="/profile" className="hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap">
              {t.nav.profile}
            </Link>
            <a
              href="/rainwise-code.zip"
              download="rainwise-code.zip"
              className="text-[var(--rw-accent-soft)] hover:underline font-medium transition-colors whitespace-nowrap"
              title="Download entire project code archive"
            >
              Download Code (ZIP)
            </a>
          </div>
        </div>
      </footer>
      <LiveVoiceAssistant />
    </div>
  );
}
