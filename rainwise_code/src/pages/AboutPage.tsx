import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function AboutPage() {
  const { t } = useLanguage();

  return (
    <div className="bg-[var(--rw-canvas)]">
      <div className="mx-auto max-w-[920px] px-5 py-12 sm:px-8 sm:py-16 space-y-12">
        {/* Clean Intro */}
        <section className="space-y-5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--rw-text)] leading-[1.12]">
            {t.about.title}
          </h1>
          <p className="text-base leading-relaxed text-[var(--rw-text-body)] max-w-2xl">
            {t.about.p1}
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <Link
              to="/calculator"
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--rw-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap"
            >
              {t.about.ctaCalc}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/maintenance"
              className="text-sm font-medium text-[var(--rw-text-body)] hover:text-[var(--rw-accent-soft)] transition-colors whitespace-nowrap"
            >
              {t.about.ctaMaint}
            </Link>
          </div>
        </section>

        {/* Neat Explanation of the Website */}
        <section className="space-y-5 border-t border-[var(--rw-border)] pt-10">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--rw-text)]">
            {t.about.methodTitle}
          </h2>

          <div className="divide-y divide-[var(--rw-border)] border-t border-b border-[var(--rw-border)]">
            {t.about.methodologySteps.map((step) => (
              <div
                key={step.index}
                className="py-4 grid gap-2 sm:grid-cols-12 sm:gap-6 items-baseline"
              >
                <h3 className="sm:col-span-4 font-display text-base font-semibold text-[var(--rw-text)]">
                  <span className="font-mono-tabular text-xs text-[var(--rw-accent-soft)] mr-2">
                    {step.index}.
                  </span>
                  {step.title}
                </h3>
                <p className="sm:col-span-8 text-sm leading-relaxed text-[var(--rw-text-body)]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Quiet Footer Row */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-[var(--rw-text-muted)]">
          <p>{t.footer.archiveCredit}</p>
          <Link
            to="/contact"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--rw-accent-soft)] hover:underline transition-colors whitespace-nowrap"
          >
            {t.footer.contactUs}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      </div>
    </div>
  );
}
