import React from 'react';
import { MaintenanceSchedule } from '../components/MaintenanceSchedule';
import { useLanguage } from '../context/LanguageContext';

export function MaintenancePage() {
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-medium text-cyan-300">{t.maintenance.pageKicker}</p>
        <h1 className="font-display text-3xl font-bold text-slate-50">
          {t.maintenance.pageTitle}
        </h1>
        <p className="text-sm leading-relaxed text-slate-300">
          {t.maintenance.pageSubtitle}
        </p>
      </div>

      <MaintenanceSchedule />
    </div>
  );
}
