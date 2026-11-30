import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

const METHODOLOGY_STEPS = [
  {
    index: '01',
    title: 'Observed 1990–2025 Climate Data',
    span: 'lg:col-span-7',
    body: 'Instead of relying on generic regional averages, Rainwise queries the Open-Meteo Historical Weather Archive (ERA5 Reanalysis) across 1990–2025 completed calendar years—or individual recent years—so you see exact monthly wet-to-dry seasonality for your coordinates.',
    meta: '36-year ERA5 archive · Monthly mm resolution · Real-time forecast & AQI readiness',
  },
  {
    index: '02',
    title: 'Surface Runoff Physics',
    span: 'lg:col-span-5',
    body: 'Every roof surface sheds water differently. Rainwise models six surface coefficients—from standing-seam metal (0.90) to vegetated green roofs (0.40)—and deducts configurable first-flush, splash, and screen losses before reporting usable yield.',
    meta: 'Gross (L) = Area (m²) × Rainfall (mm) × C',
  },
  {
    index: '03',
    title: 'Practical Cistern Sizing',
    span: 'lg:col-span-5',
    body: 'Tank recommendations balance household daily demand over a 21-day dry-weather buffer while capping storage at 35% of annual usable capture and matching standard commercial tank volumes from 1,000 L to 50,000 L.',
    meta: '1,000 L – 50,000 L standard tiers · Transparent cost & payback assumptions',
  },
  {
    index: '04',
    title: 'Long-Term System Stewardship',
    span: 'lg:col-span-7',
    body: 'Water quality and capture efficiency depend on upkeep. Rainwise pairs feasibility modeling with recurring maintenance tracking for gutters, leaf guards, first-flush diverters, inlet filters, and cisterns—never overstating non-potable water as drinking-ready without treatment.',
    meta: 'Recurring task intervals · Browser alerts · Print & PDF engineering reports',
  },
] as const;

const AUDIENCE_USE_CASES = [
  {
    title: 'Homeowners & Residential Sites',
    detail:
      'Evaluate whether rooftop capture can offset garden irrigation, laundry, toilet flushing, or supplemental household supply before ordering tanks and plumbing.',
  },
  {
    title: 'Architects & Site Planners',
    detail:
      'Compare roof material runoff performance side by side and export clean 12-month feasibility PDF snapshots for client briefings and site reviews.',
  },
  {
    title: 'Schools & Community Facilities',
    detail:
      'Demonstrate real hydrological math—how roof footprint, local rainfall seasonality, and system losses interact—using an interactive 3D catchment model.',
  },
  {
    title: 'Facility & System Stewards',
    detail:
      'Keep existing catchment hardware clean and productive with recurring inspection schedules tied to local rainfall probability and particulate air quality.',
  },
] as const;

export function AboutPage() {
  return (
    <div className="bg-[#060B18]">
      {/* Opening Mission Hero + Schematic */}
      <section className="border-b border-slate-800/80">
        <div className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-cyan-300">About Rainwise</p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.08] text-balance">
                  Engineering clarity for rooftop rainwater harvesting.
                </h1>
                <p className="text-base leading-relaxed text-slate-300 max-w-2xl">
                  Rainwise is a rainwater harvesting feasibility and awareness platform built to help homeowners,
                  planners, and communities size catchment systems using real historical precipitation rather than
                  rough rules of thumb.
                </p>
                <p className="text-sm leading-relaxed text-slate-400 max-w-2xl">
                  Every calculation states its climate archive source, observation period, runoff coefficient, and
                  assumed system losses openly—while keeping user accounts, saved site snapshots, and maintenance
                  schedules strictly private to each owner.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/calculator"
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
                >
                  Open Feasibility Calculator
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/maintenance"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-violet-400/60 hover:text-violet-200 whitespace-nowrap shrink-0"
                >
                  View Maintenance Schedule
                </Link>
              </div>
            </div>

            {/* Domain Architectural Flow Diagram */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0E1730] p-6">
              <div className="space-y-1">
                <p className="text-xs font-medium text-violet-300">System Architecture</p>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  From Rooftop Drop to Usable Reserve
                </h2>
              </div>

              <svg
                viewBox="0 0 380 230"
                role="img"
                aria-label="Schematic showing rooftop catchment, first-flush diverter, storage cistern, and water demand balance"
                className="my-5 w-full h-auto"
              >
                <defs>
                  <linearGradient id="rw-flow-grad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#22D3EE" />
                    <stop offset="100%" stopColor="#8B5CF6" />
                  </linearGradient>
                </defs>

                {/* Roof plane */}
                <polygon
                  points="32,68 176,34 196,44 52,78"
                  fill="#1E293B"
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                />
                <text x="42" y="24" fill="#CBD5E1" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">
                  1. Catchment Surface (C = 0.40–0.90)
                </text>

                {/* Rain streaks */}
                <line x1="65" y1="30" x2="58" y2="54" stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.55" />
                <line x1="108" y1="26" x2="101" y2="48" stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.55" />
                <line x1="150" y1="22" x2="143" y2="40" stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.55" />

                {/* Gutter & First-flush */}
                <rect x="34" y="88" width="136" height="36" rx="6" fill="#091124" stroke="#334155" />
                <text x="44" y="104" fill="#E2E8F0" fontSize="10.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  2. Leaf Screen &amp; First-Flush
                </text>
                <text x="44" y="117" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  ~15% system loss allowance
                </text>

                {/* Pipe connector */}
                <path d="M 170 106 L 214 106 L 214 134" fill="none" stroke="url(#rw-flow-grad)" strokeWidth="2.5" />

                {/* Cistern */}
                <rect x="214" y="64" width="134" height="114" rx="8" fill="#091124" stroke="#22D3EE" strokeOpacity="0.65" />
                <rect x="220" y="110" width="122" height="62" rx="4" fill="#0E7490" fillOpacity="0.45" />
                <line x1="220" y1="110" x2="342" y2="110" stroke="#22D3EE" strokeWidth="1.5" />
                <text x="226" y="83" fill="#F8FAFC" fontSize="11" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  3. Cistern Buffer
                </text>
                <text x="226" y="97" fill="#A5F3FC" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  21-day dry sizing
                </text>
                <text x="226" y="144" fill="#E0F2FE" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  1,000–50,000 L
                </text>

                {/* Outflow */}
                <rect x="34" y="146" width="150" height="44" rx="6" fill="#091124" stroke="#8B5CF6" strokeOpacity="0.5" />
                <text x="44" y="164" fill="#EDE9FE" fontSize="10.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  4. Filtered End Use
                </text>
                <text x="44" y="179" fill="#94A3B8" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
                  Irrigation, flushing &amp; demand
                </text>
                <path d="M 214 168 L 184 168" fill="none" stroke="#8B5CF6" strokeWidth="2" />
              </svg>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3.5 text-xs text-slate-400">
                <span>1 mm rain on 1 m² = 1 L gross volume</span>
                <span className="font-mono-tabular text-cyan-300">C = 0.40 – 0.90</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Methodology & Data Provenance Bento */}
      <section className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 space-y-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-violet-300">Methodology &amp; Sources</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 text-balance">
            Transparent data and physics at every step
          </h2>
          <p className="text-sm text-slate-300">
            Rainwise separates observed climate history from engineering assumptions so you can audit and edit
            every number in your feasibility report.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {METHODOLOGY_STEPS.map((step) => (
            <article
              key={step.index}
              className={`${step.span} rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 flex flex-col justify-between space-y-4`}
            >
              <div className="space-y-2.5">
                <h3 className="font-display text-lg font-semibold text-slate-50">
                  <span className="font-mono-tabular text-cyan-300 mr-2">{step.index}.</span>
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">{step.body}</p>
              </div>
              <p className="border-t border-slate-800/80 pt-3 font-mono-tabular text-xs text-slate-400">
                {step.meta}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Who It Serves & Commitments */}
      <section className="border-t border-slate-800/80 bg-[#080E20]">
        <div className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 space-y-8">
          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-4 space-y-2">
              <p className="text-xs font-medium text-cyan-300">Who Uses Rainwise</p>
              <h2 className="font-display text-2xl font-bold text-slate-50 text-balance">
                Built for practical water planning
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                Whether sizing a single backyard cistern or teaching catchment hydrology, Rainwise keeps every
                assumption visible and exportable.
              </p>
            </div>

            <div className="lg:col-span-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {AUDIENCE_USE_CASES.map((item) => (
                <div key={item.title} className="border-t border-slate-800/90 pt-4 space-y-1.5">
                  <h3 className="font-display text-base font-semibold text-slate-100">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-400">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Closing Action Strip */}
          <div className="rounded-xl border border-slate-800 bg-[#0E1730] p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-50">
                Ready to evaluate your roof?
              </h2>
              <p className="text-xs text-slate-300">
                Look up 1990–2025 historical rainfall for your location, size a tank, and download a PDF report.
              </p>
            </div>
            <Link
              to="/calculator"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              Start Feasibility Check
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
