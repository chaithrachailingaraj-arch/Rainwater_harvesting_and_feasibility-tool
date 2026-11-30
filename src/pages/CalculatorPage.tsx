import React from 'react';
import { CalculatorWorkspace } from '../components/CalculatorWorkspace';

export function CalculatorPage() {
  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-8">
      <div className="no-print max-w-2xl space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-50">
          Rainwater Feasibility Calculator
        </h1>
        <p className="text-sm leading-relaxed text-slate-300">
          Geocode any location to load observed historical monthly rainfall, compare roof materials,
          inspect the 3D cistern model, and export a print-ready report.
        </p>
      </div>

      <CalculatorWorkspace allowSave={true} />
    </div>
  );
}
