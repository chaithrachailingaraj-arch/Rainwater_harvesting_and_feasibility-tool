import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const STEP_SPANS = ['lg:col-span-7', 'lg:col-span-5', 'lg:col-span-5', 'lg:col-span-7'] as const;

export function AboutPage() {
  const { t } = useLanguage();

  return (
    <div className="bg-[#060B18]">
      {/* Opening Mission Hero + Schematic */}
      <section className="border-b border-slate-800/80">
        <div className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-cyan-300">{t.about.kicker}</p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.08] text-balance">
                  {t.about.title}
                </h1>
                <p className="text-base leading-relaxed text-slate-300 max-w-2xl">
                  {t.about.p1}
                </p>
                <p className="text-sm leading-relaxed text-slate-400 max-w-2xl">
                  {t.about.p2}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/calculator"
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
                >
                  {t.about.ctaCalc}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/maintenance"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-violet-400/60 hover:text-violet-200 whitespace-nowrap shrink-0"
                >
                  {t.about.ctaMaint}
                </Link>
              </div>
            </div>

            {/* Domain Architectural Flow Diagram */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0E1730] p-6">
              <div className="space-y-1">
                <p className="text-xs font-medium text-violet-300">{t.about.archKicker}</p>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {t.about.archTitle}
                </h2>
              </div>

              <svg
                viewBox="0 0 380 230"
                role="img"
                aria-label={t.about.archTitle}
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
                  {t.about.diagramStep1}
                </text>

                {/* Rain streaks */}
                <line x1="65" y1="30" x2="58" y2="54" stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.55" />
                <line x1="108" y1="26" x2="101" y2="48" stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.55" />
                <line x1="150" y1="22" x2="143" y2="40" stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.55" />

                {/* Gutter & First-flush */}
                <rect x="34" y="88" width="136" height="36" rx="6" fill="#091124" stroke="#334155" />
                <text x="44" y="104" fill="#E2E8F0" fontSize="10.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  {t.about.diagramStep2}
                </text>
                <text x="44" y="117" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  {t.about.diagramStep2Sub}
                </text>

                {/* Pipe connector */}
                <path d="M 170 106 L 214 106 L 214 134" fill="none" stroke="url(#rw-flow-grad)" strokeWidth="2.5" />

                {/* Cistern */}
                <rect x="214" y="64" width="134" height="114" rx="8" fill="#091124" stroke="#22D3EE" strokeOpacity="0.65" />
                <rect x="220" y="110" width="122" height="62" rx="4" fill="#0E7490" fillOpacity="0.45" />
                <line x1="220" y1="110" x2="342" y2="110" stroke="#22D3EE" strokeWidth="1.5" />
                <text x="226" y="83" fill="#F8FAFC" fontSize="11" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  {t.about.diagramStep3}
                </text>
                <text x="226" y="97" fill="#A5F3FC" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  {t.about.diagramStep3Sub}
                </text>
                <text x="226" y="144" fill="#E0F2FE" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  1,000–50,000 L
                </text>

                {/* Outflow */}
                <rect x="34" y="146" width="150" height="44" rx="6" fill="#091124" stroke="#8B5CF6" strokeOpacity="0.5" />
                <text x="44" y="164" fill="#EDE9FE" fontSize="10.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  {t.about.diagramStep4}
                </text>
                <text x="44" y="179" fill="#94A3B8" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
                  {t.about.diagramStep4Sub}
                </text>
                <path d="M 214 168 L 184 168" fill="none" stroke="#8B5CF6" strokeWidth="2" />
              </svg>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3.5 text-xs text-slate-400">
                <span>{t.about.diagramFootLeft}</span>
                <span className="font-mono-tabular text-cyan-300">C = 0.40 – 0.90</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Methodology & Data Provenance Bento */}
      <section className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 space-y-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-violet-300">{t.about.methodKicker}</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 text-balance">
            {t.about.methodTitle}
          </h2>
          <p className="text-sm text-slate-300">
            {t.about.methodSubtitle}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {t.about.methodologySteps.map((step, idx) => (
            <article
              key={step.index}
              className={`${STEP_SPANS[idx]} rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 flex flex-col justify-between space-y-4`}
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
              <p className="text-xs font-medium text-cyan-300">{t.about.whoKicker}</p>
              <h2 className="font-display text-2xl font-bold text-slate-50 text-balance">
                {t.about.whoTitle}
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                {t.about.whoSubtitle}
              </p>
            </div>

            <div className="lg:col-span-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {t.about.useCases.map((item) => (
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
                {t.about.closingTitle}
              </h2>
              <p className="text-xs text-slate-300">
                {t.about.closingSubtitle}
              </p>
            </div>
            <Link
              to="/calculator"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              {t.about.closingCta}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
