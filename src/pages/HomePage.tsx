import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RainwiseScene } from '../components/three/RainwiseScene';
import { WeatherDashboardWidget } from '../components/WeatherDashboardWidget';
import { AwarenessGuide } from '../components/AwarenessGuide';
import type { RoofMaterialKey } from '../lib/rainwiseMath';

export function HomePage() {
  const [heroMaterial, setHeroMaterial] = useState<RoofMaterialKey>('metal_sheet');

  return (
    <div>
      {/* Hero Section with Interactive 3D Rainwise Catchment Scene */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-[#060B18]">
        <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 lg:py-14">
          <div className="grid gap-8 lg:grid-cols-12 items-stretch">
            {/* Hero Editorial Copy */}
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-cyan-300">
                  Rainwater Harvesting Feasibility &amp; Awareness
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.08] text-balance">
                  Size your rooftop rainwater system with observed climate data.
                </h1>
                <p className="text-base leading-relaxed text-slate-300 max-w-xl">
                  Look up historical precipitation for your exact location, model catchment runoff by roof
                  material, size storage cisterns transparently, and track system maintenance over time.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5">
                <Link
                  to="/calculator"
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
                >
                  Open Feasibility Calculator
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-violet-400/60 hover:text-violet-200 whitespace-nowrap"
                >
                  Create Free Account
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-5 text-xs">
                <div>
                  <p className="font-mono-tabular text-lg font-semibold text-slate-100">ERA5</p>
                  <p className="text-slate-400">Observed annual &amp; monthly rainfall</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-lg font-semibold text-cyan-300">6 Roofs</p>
                  <p className="text-slate-400">Surface runoff coefficients</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-lg font-semibold text-violet-300">PDF</p>
                  <p className="text-slate-400">Print-ready engineering snapshot</p>
                </div>
              </div>
            </div>

            {/* Interactive 3D Viewport */}
            <div className="lg:col-span-7 flex flex-col">
              <RainwiseScene
                roofMaterial={heroMaterial}
                rainIntensity={0.68}
                tankFillRatio={0.66}
                onRoofMaterialChange={setHeroMaterial}
                className="min-h-[420px] lg:min-h-[500px] flex-1"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Real-Time Local Rainfall Probability & Air Quality (Google Search Grounded) */}
      <WeatherDashboardWidget />

      {/* Educational Harvesting Methods, Material Matrix & Maintenance Guide */}
      <AwarenessGuide />
    </div>
  );
}
