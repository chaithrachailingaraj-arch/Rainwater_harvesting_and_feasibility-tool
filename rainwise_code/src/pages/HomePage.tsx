import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RainwaterVisualVideo } from '../components/RainwaterVisualVideo';
import { WeatherDashboardWidget } from '../components/WeatherDashboardWidget';
import { AwarenessGuide } from '../components/AwarenessGuide';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export function HomePage() {
  const { user } = useAuth();
  const { t } = useLanguage();

  return (
    <div>
      {/* Hero Section with Interactive 3D Catchment Walkthrough */}
      <section className="relative overflow-hidden border-b border-[var(--rw-border)] bg-[var(--rw-canvas)]">
        <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 lg:py-14">
          <div className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[var(--rw-text)] leading-[1.08] text-balance">
                  {t.home.heroTitle}
                </h1>
                <p className="text-base leading-relaxed text-[var(--rw-text-body)] max-w-lg">
                  {t.home.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/calculator"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--rw-accent)] px-5 py-3 text-sm font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap"
                >
                  {t.home.openCalculator}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {!user && (
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface)] px-5 py-3 text-sm font-medium text-[var(--rw-text)] transition-colors hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
                  >
                    {t.home.createAccount}
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col">
              <RainwaterVisualVideo />
            </div>
          </div>
        </div>
      </section>

      {/* Live Local Rainfall & Air Quality Strip */}
      <WeatherDashboardWidget />

      {/* Concise Harvesting Methods Reference */}
      <AwarenessGuide />
    </div>
  );
}
