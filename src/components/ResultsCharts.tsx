import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLanguage } from '../context/LanguageContext';
import type { CalculationResult } from '../lib/rainwiseMath';

interface ResultsChartsProps {
  result: CalculationResult;
}

export function ResultsCharts({ result }: ResultsChartsProps) {
  const { t } = useLanguage();

  const localizedMonthly = result.monthly_breakdown.map((pt, idx) => ({
    ...pt,
    month: t.common.months[idx] ?? pt.month,
  }));

  const shortMaterialData = result.material_comparison.map((row) => ({
    name: t.common.roofMaterials[row.material_key]?.shortLabel ?? row.label.split(' / ')[0],
    usable_kl: Math.round((row.usable_collection_l / 1000) * 10) / 10,
    coeff: Math.round(row.runoff_coefficient * 100),
    isSelected: row.is_selected,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Monthly Rainfall & Collection Chart */}
      <section className="print-surface lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0E1730] p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-1 border-b border-slate-800/80 pb-4">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            {t.calculator.chartMonthlyTitle}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 print-muted">
            <span>
              {t.calculator.chartSourceLabel} {result.rainfall_source}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.calculator.chartPeriodLabel} {result.rainfall_period}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t.calculator.chartUnitsLabel}</span>
          </div>
        </div>

        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={localizedMonthly} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="#94a3b8"
                tick={{ fill: '#94a3b8', fontSize: 12 }}
                axisLine={{ stroke: '#334155' }}
              />
              <YAxis
                yAxisId="litres"
                stroke="#22d3ee"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
              />
              <YAxis
                yAxisId="mm"
                orientation="right"
                stroke="#a78bfa"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickFormatter={(v) => `${v}mm`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#091124',
                  borderColor: 'rgba(56, 189, 248, 0.35)',
                  borderRadius: '10px',
                  color: '#f1f5f9',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name: unknown) => {
                  const num = Number(value);
                  if (name === t.calculator.chartSeriesRainfall) {
                    return [`${num.toLocaleString()} mm`, String(name)];
                  }
                  return [`${Math.round(num).toLocaleString()} L`, String(name)];
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
              <Bar
                yAxisId="litres"
                dataKey="usable_litres"
                name={t.calculator.chartSeriesUsable}
                fill="#22d3ee"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Line
                yAxisId="mm"
                type="monotone"
                dataKey="rainfall_mm"
                name={t.calculator.chartSeriesRainfall}
                stroke="#a78bfa"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#a78bfa' }}
                activeDot={{ r: 5 }}
              />
              <Line
                yAxisId="litres"
                type="monotone"
                dataKey="demand_litres"
                name={t.calculator.chartSeriesDemand}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                strokeWidth={1.75}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Roof Material Runoff Comparison Chart */}
      <section className="print-surface lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0E1730] p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-1 border-b border-slate-800/80 pb-4">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            {t.calculator.chartMaterialTitle}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 print-muted">
            <span>
              {result.roof_area_m2.toLocaleString()} {t.calculator.chartRoofSuffix}
            </span>
            <span aria-hidden="true">·</span>
            <span>{result.annual_rainfall_mm.toLocaleString()} mm/yr</span>
            <span aria-hidden="true">·</span>
            <span>{t.calculator.chartYieldUnit}</span>
          </div>
        </div>

        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={shortMaterialData}
              layout="vertical"
              margin={{ top: 6, right: 18, left: 10, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
              <XAxis
                type="number"
                stroke="#94a3b8"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(v) => `${v} kL`}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={105}
                stroke="#94a3b8"
                tick={{ fill: '#cbd5e1', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#091124',
                  borderColor: 'rgba(139, 92, 246, 0.45)',
                  borderRadius: '10px',
                  color: '#f1f5f9',
                  fontSize: '12px',
                }}
                formatter={(value: unknown) => [
                  `${Number(value).toLocaleString()} kL / yr`,
                  t.calculator.chartTooltipYield,
                ]}
              />
              <Bar dataKey="usable_kl" radius={[0, 4, 4, 0]} maxBarSize={22}>
                {shortMaterialData.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={entry.isSelected ? '#22d3ee' : '#6d28d9'}
                    fillOpacity={entry.isSelected ? 1 : 0.72}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
