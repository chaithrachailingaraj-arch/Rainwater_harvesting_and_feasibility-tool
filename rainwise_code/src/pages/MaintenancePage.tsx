import React from 'react';
import { MaintenanceSchedule } from '../components/MaintenanceSchedule';
import { useLanguage } from '../context/LanguageContext';

export function MaintenancePage() {
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-medium text-[var(--rw-accent-soft)]">{t.maintenance.pageKicker}</p>
        <h1 className="font-display text-3xl font-bold text-[var(--rw-text)]">
          {t.maintenance.pageTitle}
        </h1>
        <p className="text-sm leading-relaxed text-[var(--rw-text-body)]">
          {t.maintenance.pageSubtitle}
        </p>
      </div>

      <MaintenanceSchedule />
    </div>
  );
}
