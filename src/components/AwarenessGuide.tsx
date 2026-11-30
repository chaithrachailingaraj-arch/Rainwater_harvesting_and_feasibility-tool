import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ROOF_MATERIALS, type RoofMaterialKey } from '../lib/rainwiseMath';

export function AwarenessGuide() {
  const { t } = useLanguage();

  return (
    <section id="methods" className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 space-y-16">
      {/* Harvesting Methods */}
      <div className="space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 text-balance">
            {t.awareness.methodsHeading}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {t.awareness.methodsSubtitle}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {t.awareness.methods.map((method) => (
            <article
              key={method.number}
              className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <p className="font-mono-tabular text-xs font-semibold text-cyan-300">
                  {method.number}. {t.awareness.methodLabel}
                </p>
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  {method.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">{method.summary}</p>
              </div>
              <div className="border-t border-slate-800/80 pt-3.5 space-y-1.5 text-xs text-slate-400">
                <p>
                  <strong className="text-slate-200">{t.awareness.bestSuitedFor}</strong> {method.bestFor}
                </p>
                <p>
                  <strong className="text-slate-200">{t.awareness.careFocus}</strong> {method.maintenance}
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
            {t.awareness.coeffHeading}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {t.awareness.coeffSubtitle}
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800/90 bg-[#0E1730]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#091124] text-xs text-slate-400">
              <tr>
                <th className="px-5 py-3.5 font-medium">{t.awareness.colMaterial}</th>
                <th className="px-5 py-3.5 font-medium text-right">{t.awareness.colCoeff}</th>
                <th className="px-5 py-3.5 font-medium">{t.awareness.colGuidance}</th>
                <th className="px-5 py-3.5 font-medium">{t.awareness.colInspection}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(Object.keys(ROOF_MATERIALS) as RoofMaterialKey[]).map((key) => {
                const mat = ROOF_MATERIALS[key];
                const matCopy = t.common.roofMaterials[key];
                return (
                  <tr key={key} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-100 whitespace-nowrap">
                      {matCopy.label}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold text-cyan-300">
                      {mat.runoff_coefficient.toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-xs leading-relaxed text-slate-300">
                      {matCopy.waterQualityNote}
                    </td>
                    <td className="px-5 py-3.5 text-xs leading-relaxed text-slate-400">
                      {matCopy.maintenanceNote}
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
            {t.awareness.checklistHeading}
          </h2>
          <div className="divide-y divide-slate-800/80">
            {t.awareness.checklistItems.map((item) => (
              <div
                key={item.component}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
              >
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
            {t.awareness.safeUseHeading}
          </h2>
          <ul className="space-y-3 text-sm leading-relaxed text-slate-300">
            {t.awareness.safeUseItems.map((item) => (
              <li key={item.title}>
                <strong className="text-slate-100">{item.title}</strong> {item.body}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
