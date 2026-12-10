import React, { useState } from 'react';
import { IndianRupee, Sliders } from 'lucide-react';
import type { CalculationResult } from '../lib/rainwiseMath';

interface CostEstimatorProps {
  result: CalculationResult;
}

export function CostEstimator({ result }: CostEstimatorProps) {
  const [selectedTankSize, setSelectedTankSize] = useState<number>(result.recommended_tank_l);
  const [hasFirstFlush, setHasFirstFlush] = useState<boolean>(true);
  const [hasPump, setHasPump] = useState<boolean>(true);
  const [tankMaterial, setTankMaterial] = useState<'poly' | 'stainless' | 'concrete'>('poly');
  const [laborTier, setLaborTier] = useState<'diy' | 'standard' | 'premium'>('standard');

  const roofArea = result.roof_area_m2;
  const perimeterM = (result.roof_length_m + result.roof_width_m) * 2;

  // Conversion rate: ~83 INR per USD baseline for Indian material/labor context
  const USD_TO_INR = 83;

  const gutterCostPerMInr = Math.round(16 * USD_TO_INR);
  const guttersTotal = Math.round(perimeterM * gutterCostPerMInr);

  const firstFlushCost = hasFirstFlush ? Math.round(180 * USD_TO_INR) : 0;

  let tankUnitCostPerLUsd = 0.22;
  if (tankMaterial === 'stainless') tankUnitCostPerLUsd = 0.65;
  if (tankMaterial === 'concrete') tankUnitCostPerLUsd = 0.45;
  const tankBaseCost = Math.round(selectedTankSize * tankUnitCostPerLUsd * USD_TO_INR);

  const filtrationCost = Math.round((roofArea > 150 ? 520 : 280) * USD_TO_INR);
  const pumpCost = hasPump ? Math.round((selectedTankSize >= 15000 ? 550 : 350) * USD_TO_INR) : 0;

  let laborMultiplier = 1.0;
  if (laborTier === 'diy') laborMultiplier = 0.25;
  if (laborTier === 'premium') laborMultiplier = 1.6;

  const baseInstallLabor = Math.round((450 + selectedTankSize * 0.03 + roofArea * 1.5) * laborMultiplier * USD_TO_INR);

  const totalCostInr = guttersTotal + firstFlushCost + tankBaseCost + filtrationCost + pumpCost + baseInstallLabor;

  const annualUsableKl = result.usable_collection_l / 1000;
  // Estimated municipal/tanker water cost saved (~₹200 per kL in India)
  const estimatedAnnualSavingsInr = Math.round(annualUsableKl * 200);
  const paybackYears = estimatedAnnualSavingsInr > 0 ? (totalCostInr / estimatedAnnualSavingsInr).toFixed(1) : '—';

  return (
    <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 space-y-6">
      <div className="flex flex-col gap-1 border-b border-[var(--rw-border)] pb-4">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-5 w-5 text-[var(--rw-accent-soft)]" />
          <h3 className="font-display text-lg font-semibold text-[var(--rw-text)]">
            Rain Harvesting System Cost & ROI Estimator (₹ INR)
          </h3>
        </div>
        <p className="text-xs text-[var(--rw-text-muted)]">
          Customize tank size, materials, filtration accessories, and installation tier to preview estimated costs in Indian Rupees (₹) and savings.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls Column */}
        <div className="lg:col-span-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">
                Cistern Tank Capacity (Litres)
              </span>
              <select
                value={selectedTankSize}
                onChange={(e) => setSelectedTankSize(Number(e.target.value))}
                className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
              >
                {[1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz.toLocaleString()} Litres {sz === result.recommended_tank_l ? '(Recommended)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">
                Tank Material Quality
              </span>
              <select
                value={tankMaterial}
                onChange={(e) => setTankMaterial(e.target.value as any)}
                className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
              >
                <option value="poly">UV-Stabilized Polyethylene (Standard)</option>
                <option value="concrete">Modular Precast Concrete (Underground/Durability)</option>
                <option value="stainless">Marine-Grade Stainless Steel (Premium)</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">
                Installation & Labor Tier
              </span>
              <select
                value={laborTier}
                onChange={(e) => setLaborTier(e.target.value as any)}
                className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
              >
                <option value="diy">DIY Self-Installation (Lowest Labor)</option>
                <option value="standard">Standard Professional Plumbing & Pad</option>
                <option value="premium">Turnkey Premium Contractor & Reticulation</option>
              </select>
            </label>

            <div className="flex flex-col justify-end space-y-2 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-[var(--rw-text)]">
                <input
                  type="checkbox"
                  checked={hasFirstFlush}
                  onChange={(e) => setHasFirstFlush(e.target.checked)}
                  className="rounded border-[var(--rw-border-strong)] text-[var(--rw-accent)] focus:ring-[var(--rw-accent)]"
                />
                Include First-Flush Diverter (~₹{(180 * USD_TO_INR).toLocaleString()})
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-[var(--rw-text)]">
                <input
                  type="checkbox"
                  checked={hasPump}
                  onChange={(e) => setHasPump(e.target.checked)}
                  className="rounded border-[var(--rw-border-strong)] text-[var(--rw-accent)] focus:ring-[var(--rw-accent)]"
                />
                Include Submersible/Booster Pump (~₹{(350 * USD_TO_INR).toLocaleString()}+)
              </label>
            </div>
          </div>
        </div>

        {/* Breakdown & Summary Column */}
        <div className="lg:col-span-6 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-5 space-y-4 flex flex-col justify-between">
          <div>
            <h4 className="font-display text-sm font-semibold text-[var(--rw-text)] mb-3 flex items-center gap-1.5">
              <Sliders className="h-4 w-4 text-[var(--rw-secondary-soft)]" />
              Itemized Cost Breakdown (₹ Rupees)
            </h4>
            <div className="divide-y divide-[var(--rw-border)] text-xs">
              <div className="flex justify-between py-1.5">
                <span className="text-[var(--rw-text-muted)]">Perimeter Gutters & Downspouts ({perimeterM}m)</span>
                <span className="font-mono-tabular font-medium text-[var(--rw-text)]">₹{guttersTotal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[var(--rw-text-muted)]">Cistern Tank ({selectedTankSize.toLocaleString()}L {tankMaterial})</span>
                <span className="font-mono-tabular font-medium text-[var(--rw-text)]">₹{tankBaseCost.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[var(--rw-text-muted)]">Inlet Strainer & Filtration System</span>
                <span className="font-mono-tabular font-medium text-[var(--rw-text)]">₹{filtrationCost.toLocaleString()}</span>
              </div>
              {hasFirstFlush && (
                <div className="flex justify-between py-1.5">
                  <span className="text-[var(--rw-text-muted)]">First-Flush Diverter Standpipe</span>
                  <span className="font-mono-tabular font-medium text-[var(--rw-text)]">₹{firstFlushCost.toLocaleString()}</span>
                </div>
              )}
              {hasPump && (
                <div className="flex justify-between py-1.5">
                  <span className="text-[var(--rw-text-muted)]">Pressure Booster Pump & Fittings</span>
                  <span className="font-mono-tabular font-medium text-[var(--rw-text)]">₹{pumpCost.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between py-1.5">
                <span className="text-[var(--rw-text-muted)]">Installation, Pad & Labor ({laborTier})</span>
                <span className="font-mono-tabular font-medium text-[var(--rw-text)]">₹{baseInstallLabor.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--rw-border)] pt-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--rw-text-body)]">
                Estimated Total System Cost
              </span>
              <span className="font-mono-tabular text-2xl font-bold text-[var(--rw-accent-soft)]">
                ₹{totalCostInr.toLocaleString()} INR
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
              <div className="rounded-lg bg-[var(--rw-surface)] p-2.5 border border-[var(--rw-border)]">
                <p className="text-[var(--rw-text-muted)]">Est. Annual Water Savings</p>
                <p className="mt-0.5 font-mono-tabular text-sm font-semibold text-[var(--rw-text)]">
                  ~₹{estimatedAnnualSavingsInr.toLocaleString()} / yr
                </p>
              </div>
              <div className="rounded-lg bg-[var(--rw-surface)] p-2.5 border border-[var(--rw-border)]">
                <p className="text-[var(--rw-text-muted)]">Estimated Payback Period</p>
                <p className="mt-0.5 font-mono-tabular text-sm font-semibold text-[var(--rw-secondary-soft)]">
                  ~{paybackYears} Years
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
