import React, { useState } from 'react';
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
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { CalculationResult } from '../lib/rainwiseMath';
import { useThemePalette } from '../lib/theme';

interface ResultsChartsProps {
  result: CalculationResult;
}

export function ResultsCharts({ result }: ResultsChartsProps) {
  const { t } = useLanguage();
  const palette = useThemePalette();
  const [showYearTable, setShowYearTable] = useState(false);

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

  const yearlyData = result.yearly_breakdown || [];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Monthly Rainfall & Collection Chart */}
        <section className="print-surface lg:col-span-7 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 sm:p-6">
          <div className="mb-4 flex flex-col gap-1 border-b border-[var(--rw-border)] pb-4">
            <h3 className="font-display text-lg font-semibold text-[var(--rw-text)]">
              {t.calculator.chartMonthlyTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--rw-text-muted)] print-muted">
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
                <CartesianGrid strokeDasharray="3 3" stroke={palette.chartGrid} vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke={palette.chartTick}
                  tick={{ fill: palette.chartTick, fontSize: 12 }}
                  axisLine={{ stroke: palette.chartAxis }}
                />
                <YAxis
                  yAxisId="litres"
                  stroke={palette.chartBarPrimary}
                  tick={{ fill: palette.chartTick, fontSize: 11 }}
                  axisLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
                />
                <YAxis
                  yAxisId="mm"
                  orientation="right"
                  stroke={palette.chartLineRain}
                  tick={{ fill: palette.chartTick, fontSize: 11 }}
                  axisLine={false}
                  tickFormatter={(v) => `${v}mm`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: palette.chartTooltipBg,
                    borderColor: palette.chartTooltipBorder,
                    borderRadius: '10px',
                    color: palette.chartTooltipText,
                    fontSize: '12px',
                    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value);
                    if (name === t.calculator.chartSeriesRainfall) {
                      return [`${num.toLocaleString()} mm`, String(name)];
                    }
                    return [`${Math.round(num).toLocaleString()} L`, String(name)];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: palette.chartLabel }} />
                <Bar
                  yAxisId="litres"
                  dataKey="usable_litres"
                  name={t.calculator.chartSeriesUsable}
                  fill={palette.chartBarPrimary}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Line
                  yAxisId="mm"
                  type="monotone"
                  dataKey="rainfall_mm"
                  name={t.calculator.chartSeriesRainfall}
                  stroke={palette.chartLineRain}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: palette.chartLineRain }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  yAxisId="litres"
                  type="monotone"
                  dataKey="demand_litres"
                  name={t.calculator.chartSeriesDemand}
                  stroke={palette.chartLineDemand}
                  strokeDasharray="4 4"
                  strokeWidth={1.75}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Roof Material Runoff Comparison Chart */}
        <section className="print-surface lg:col-span-5 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 sm:p-6">
          <div className="mb-4 flex flex-col gap-1 border-b border-[var(--rw-border)] pb-4">
            <h3 className="font-display text-lg font-semibold text-[var(--rw-text)]">
              {t.calculator.chartMaterialTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--rw-text-muted)] print-muted">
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
                <CartesianGrid strokeDasharray="3 3" stroke={palette.chartGrid} horizontal={false} />
                <XAxis
                  type="number"
                  stroke={palette.chartTick}
                  tick={{ fill: palette.chartTick, fontSize: 11 }}
                  tickFormatter={(v) => `${v} kL`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={105}
                  stroke={palette.chartTick}
                  tick={{ fill: palette.chartLabel, fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: palette.chartTooltipBg,
                    borderColor: palette.chartTooltipBorder,
                    borderRadius: '10px',
                    color: palette.chartTooltipText,
                    fontSize: '12px',
                    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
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
                      fill={entry.isSelected ? palette.chartBarPrimary : palette.chartBarSecondary}
                      fillOpacity={entry.isSelected ? 1 : 0.72}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* All Years Rainfall & Harvestable Rainwater up to 2026 */}
      {yearlyData.length > 1 && (
        <section className="print-surface rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--rw-border)] pb-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-[var(--rw-text)]">
                {t.calculator.chartYearlyTitle}
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--rw-text-muted)]">
                <span className="font-mono-tabular font-semibold text-[var(--rw-text)]">
                  {yearlyData[0]?.year}–{yearlyData[yearlyData.length - 1]?.year} ({yearlyData.length} yrs)
                </span>
                {typeof result.cumulative_rainfall_all_years_mm === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.calculator.allYearsTotalRain}{' '}
                      <strong className="font-mono-tabular text-[var(--rw-text)]">
                        {Math.round(result.cumulative_rainfall_all_years_mm).toLocaleString()} mm
                      </strong>
                    </span>
                  </>
                )}
                {typeof result.cumulative_usable_all_years_l === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.calculator.allYearsTotalWater}{' '}
                      <strong className="font-mono-tabular text-[var(--rw-accent-soft)]">
                        {Math.round(result.cumulative_usable_all_years_l).toLocaleString()} L
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowYearTable((v) => !v)}
              className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3 py-1.5 text-xs font-medium text-[var(--rw-text)] hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
            >
              {showYearTable ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showYearTable ? t.calculator.hideAllYearsBtn : t.calculator.showAllYearsBtn}
            </button>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={yearlyData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={palette.chartGrid} vertical={false} />
                <XAxis
                  dataKey="year"
                  stroke={palette.chartTick}
                  tick={{ fill: palette.chartTick, fontSize: 11 }}
                  axisLine={{ stroke: palette.chartAxis }}
                  interval={yearlyData.length > 20 ? 3 : 1}
                />
                <YAxis
                  yAxisId="litres"
                  stroke={palette.chartBarPrimary}
                  tick={{ fill: palette.chartTick, fontSize: 11 }}
                  axisLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
                />
                <YAxis
                  yAxisId="mm"
                  orientation="right"
                  stroke={palette.chartLineRain}
                  tick={{ fill: palette.chartTick, fontSize: 11 }}
                  axisLine={false}
                  tickFormatter={(v) => `${v}mm`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: palette.chartTooltipBg,
                    borderColor: palette.chartTooltipBorder,
                    borderRadius: '10px',
                    color: palette.chartTooltipText,
                    fontSize: '12px',
                    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.12)',
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value);
                    if (name === t.calculator.rainCol) {
                      return [`${num.toLocaleString()} mm`, String(name)];
                    }
                    return [`${Math.round(num).toLocaleString()} L`, String(name)];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: palette.chartLabel }} />
                <Bar
                  yAxisId="litres"
                  dataKey="usable_litres"
                  name={t.calculator.usableWaterCol}
                  fill={palette.chartBarPrimary}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={18}
                />
                <Line
                  yAxisId="mm"
                  type="monotone"
                  dataKey="rainfall_mm"
                  name={t.calculator.rainCol}
                  stroke={palette.chartLineRain}
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {showYearTable && (
            <div className="max-h-72 overflow-y-auto rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[var(--rw-border)] bg-[var(--rw-surface)] text-[var(--rw-text-muted)]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">{t.calculator.yearCol}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.calculator.rainCol}</th>
                    <th className="px-4 py-2.5 font-semibold text-right">{t.calculator.usableWaterCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rw-border)] font-mono-tabular">
                  {[...yearlyData].reverse().map((row) => (
                    <tr key={row.year} className="hover:bg-[var(--rw-surface-hover)]">
                      <td className="px-4 py-2 font-semibold text-[var(--rw-text)]">{row.year}</td>
                      <td className="px-4 py-2 text-right text-[var(--rw-text-body)]">
                        {row.rainfall_mm.toLocaleString()} mm
                      </td>
                      <td className="px-4 py-2 text-right font-semibold text-[var(--rw-accent-soft)]">
                        {Math.round(row.usable_litres).toLocaleString()} L
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
