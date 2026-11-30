import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RainwaterVisualVideo } from '../components/RainwaterVisualVideo';
import { WeatherDashboardWidget } from '../components/WeatherDashboardWidget';
import { AwarenessGuide } from '../components/AwarenessGuide';
import { useLanguage } from '../context/LanguageContext';

export function HomePage() {
  const { t } = useLanguage();

  return (
    <div>
      {/* Hero Section with Unified Interactive 3D Catchment Walkthrough */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-[#060B18]">
        <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 lg:py-14">
          <div className="grid gap-8 lg:grid-cols-12 items-stretch">
            {/* Hero Editorial Copy */}
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-cyan-300">
                  {t.home.kicker}
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.08] text-balance">
                  {t.home.heroTitle}
                </h1>
                <p className="text-base leading-relaxed text-slate-300 max-w-xl">
                  {t.home.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5">
                <Link
                  to="/calculator"
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
                >
                  {t.home.openCalculator}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-violet-400/60 hover:text-violet-200 whitespace-nowrap"
                >
                  {t.home.createAccount}
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-5 text-xs">
                <div>
                  <p className="font-mono-tabular text-lg font-semibold text-slate-100">ERA5</p>
                  <p className="text-slate-400">{t.home.stat1Label}</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-lg font-semibold text-cyan-300">{t.home.stat2Title}</p>
                  <p className="text-slate-400">{t.home.stat2Label}</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-lg font-semibold text-violet-300">PDF</p>
                  <p className="text-slate-400">{t.home.stat3Label}</p>
                </div>
              </div>
            </div>

            {/* Unified Interactive 3D Visual Video Viewport */}
            <div className="lg:col-span-7 flex flex-col">
              <RainwaterVisualVideo />
            </div>
          </div>
        </div>
      </section>

      {/* Real-Time Local Rainfall Probability & Air Quality */}
      <WeatherDashboardWidget />

      {/* Educational Harvesting Methods, Material Matrix & Maintenance Guide */}
      <AwarenessGuide />
    </div>
  );
}
