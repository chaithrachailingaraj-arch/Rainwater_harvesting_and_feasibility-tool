import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function AwarenessGuide() {
  const { t } = useLanguage();

  return (
    <section id="methods" className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 sm:py-16 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-display text-2xl font-bold text-[var(--rw-text)] text-balance">
            {t.awareness.methodsHeading}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--rw-text-muted)]">
            {t.awareness.methodsSubtitle}
          </p>
        </div>

        <Link
          to="/maintenance"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rw-accent-soft)] hover:underline transition-colors whitespace-nowrap shrink-0"
        >
          {t.footer.maintenanceSchedule}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-8 md:grid-cols-3 border-t border-[var(--rw-border)] pt-8">
        {t.awareness.methods.map((method) => (
          <div key={method.number} className="space-y-2">
            <h3 className="font-display text-base font-semibold text-[var(--rw-text)]">
              <span className="font-mono-tabular text-xs text-[var(--rw-accent-soft)] mr-2">
                {method.number}.
              </span>
              {method.title}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--rw-text-body)]">{method.summary}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
