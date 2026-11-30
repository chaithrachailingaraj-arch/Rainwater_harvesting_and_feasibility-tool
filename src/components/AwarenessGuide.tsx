import React from 'react';
import { ROOF_MATERIALS, type RoofMaterialKey } from '../lib/rainwiseMath';

const HARVESTING_METHODS = [
  {
    number: '01',
    title: 'Rooftop Catchment to Above-Ground Cistern',
    summary:
      'Collects roof runoff through screened eaves gutters and a vertical first-flush diverter into UV-stabilized polyethylene or stainless tanks.',
    bestFor: 'Residential homes, garden irrigation, laundry, and toilet flushing',
    maintenance: 'Clean leaf guards seasonally; drain first-flush standpipe after dry spells.',
  },
  {
    number: '02',
    title: 'Vortex Pre-Filter & Underground Storage',
    summary:
      'Routes larger roof areas through a self-cleaning vortex or wedge-wire filter into buried concrete or modular cisterns, preserving yard space.',
    bestFor: 'Larger footprints, high-rainfall regions, and multi-unit buildings',
    maintenance: 'Inspect vortex mesh quarterly and service submersible booster pumps annually.',
  },
  {
    number: '03',
    title: 'Overflow Recharge Well & Percolation Trench',
    summary:
      'Directs tank overflow into gravel-filled recharge trenches or shallow bores so heavy storm surges replenish local soil moisture rather than flooding drains.',
    bestFor: 'Monsoon climates and properties with permeable sub-soils',
    maintenance: 'Clear silt trap chambers before peak rainy months.',
  },
];

const MAINTENANCE_SCHEDULE = [
  {
    component: 'Roof Gutters & Leaf Screens',
    cadence: 'Every 3 months & before wet season',
    action: 'Clear leaves, twigs, and nesting debris to prevent overflow and organic staining.',
  },
  {
    component: 'First-Flush Diverter Standpipe',
    cadence: 'After major dry-to-wet transitions',
    action: 'Unscrew cleanout cap to drain trapped dust, pollen, and bird droppings.',
  },
  {
    component: 'Inlet Mesh & Cartridge Filters',
    cadence: 'Every 3–6 months',
    action: 'Rinse stainless inlet strainers; replace sediment or carbon cartridges per flow drop.',
  },
  {
    component: 'Storage Tank & Mosquito Screens',
    cadence: 'Every 12–24 months',
    action: 'Verify light-tight lids and insect mesh seals; flush accumulated tank bottom sediment.',
  },
];

export function AwarenessGuide() {
  return (
    <section id="methods" className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 space-y-16">
      {/* Harvesting Methods */}
      <div className="space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 text-balance">
            Harvesting Methods &amp; System Components
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Selecting the right catchment architecture depends on annual rainfall distribution, roof material,
            and whether water will serve outdoor irrigation or filtered non-potable household uses.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {HARVESTING_METHODS.map((method) => (
            <article
              key={method.number}
              className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <p className="font-mono-tabular text-xs font-semibold text-cyan-300">
                  {method.number}. Method
                </p>
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  {method.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">{method.summary}</p>
              </div>
              <div className="border-t border-slate-800/80 pt-3.5 space-y-1.5 text-xs text-slate-400">
                <p>
                  <strong className="text-slate-200">Best suited for:</strong> {method.bestFor}
                </p>
                <p>
                  <strong className="text-slate-200">Care focus:</strong> {method.maintenance}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Roof Material Runoff Comparison Table */}
      <div className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-slate-50">
            Roof Surface Runoff Coefficients
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Smooth non-porous surfaces capture more rainfall per square metre. Every Rainwise calculation applies
            these surface coefficients before deducting system losses.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800/90 bg-[#0E1730]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#091124] text-xs text-slate-400">
              <tr>
                <th className="px-5 py-3.5 font-medium">Roof Material</th>
                <th className="px-5 py-3.5 font-medium text-right">Runoff Coeff.</th>
                <th className="px-5 py-3.5 font-medium">Water Quality &amp; Filtration Guidance</th>
                <th className="px-5 py-3.5 font-medium">Inspection Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(Object.keys(ROOF_MATERIALS) as RoofMaterialKey[]).map((key) => {
                const mat = ROOF_MATERIALS[key];
                return (
                  <tr key={key} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-100 whitespace-nowrap">
                      {mat.label}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold text-cyan-300">
                      {mat.runoff_coefficient.toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-xs leading-relaxed text-slate-300">
                      {mat.water_quality_note}
                    </td>
                    <td className="px-5 py-3.5 text-xs leading-relaxed text-slate-400">
                      {mat.maintenance_note}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Maintenance & Responsible Water Use */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-50">
            System Maintenance Checklist
          </h2>
          <div className="divide-y divide-slate-800/80">
            {MAINTENANCE_SCHEDULE.map((item) => (
              <div key={item.component} className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-100">{item.component}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{item.action}</p>
                </div>
                <span className="font-mono-tabular text-xs text-violet-300 shrink-0">
                  {item.cadence}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-50">
            Responsible &amp; Safe Water Use
          </h2>
          <ul className="space-y-3 text-sm leading-relaxed text-slate-300">
            <li>
              <strong className="text-slate-100">Separate potable &amp; non-potable lines:</strong> Label
              harvested rainwater taps clearly and install backflow prevention valves on mains top-up lines.
            </li>
            <li>
              <strong className="text-slate-100">Match treatment to end use:</strong> Basic leaf screening and
              first-flush diversion suffice for landscape irrigation; multi-stage filtration and UV disinfection
              are required before indoor potable contact.
            </li>
            <li>
              <strong className="text-slate-100">Keep storage sealed &amp; opaque:</strong> Block sunlight to
              prevent algae growth and maintain fine stainless mesh on vents and overflows to block mosquitoes.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
