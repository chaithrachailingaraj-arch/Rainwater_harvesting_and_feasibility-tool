import React from 'react';
import { MaintenanceSchedule } from '../components/MaintenanceSchedule';

export function MaintenancePage() {
  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-medium text-cyan-300">System Upkeep &amp; Water Quality</p>
        <h1 className="font-display text-3xl font-bold text-slate-50">
          Rainwater System Maintenance Schedule
        </h1>
        <p className="text-sm leading-relaxed text-slate-300">
          Keep roof runoff clean and prevent clogs by tracking recurring tasks across gutters,
          leaf screens, first-flush diverters, filters, and storage cisterns.
        </p>
      </div>

      <MaintenanceSchedule />
    </div>
  );
}
