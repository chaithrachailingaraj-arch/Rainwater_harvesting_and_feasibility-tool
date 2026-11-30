import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalculatorWorkspace } from '../components/CalculatorWorkspace';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { fetchProfile, type SavedCalculationRecord, type UserProfileRecord } from '../lib/apiClient';
import { validateAndCalculate, type CalculationResult, type RoofMaterialKey } from '../lib/rainwiseMath';

export function CalculatorPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  const snapshotRecord = (location.state as { snapshot?: SavedCalculationRecord } | null)?.snapshot ?? null;

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(Boolean(user));
  const [initialCalc, setInitialCalc] = useState<CalculationResult | null>(null);

  useEffect(() => {
    if (snapshotRecord) {
      const reconstructed = validateAndCalculate({
        location_name: snapshotRecord.location_name,
        latitude: snapshotRecord.latitude,
        longitude: snapshotRecord.longitude,
        rainfall_source: snapshotRecord.rainfall_source,
        rainfall_period: snapshotRecord.rainfall_period,
        is_manual_rainfall: snapshotRecord.is_manual_rainfall,
        roof_length_m: Number(snapshotRecord.roof_length_m),
        roof_width_m: Number(snapshotRecord.roof_width_m),
        roof_material: snapshotRecord.roof_material as RoofMaterialKey,
        system_loss_rate: Number(snapshotRecord.system_loss_rate),
        household_demand_l_day: Number(snapshotRecord.household_demand_l_day),
        monthly_rainfall_mm: Array.isArray(snapshotRecord.monthly_rainfall_mm)
          ? snapshotRecord.monthly_rainfall_mm.map(Number)
          : undefined,
        annual_rainfall_mm: Number(snapshotRecord.annual_rainfall_mm),
      });
      setInitialCalc(reconstructed);
    }
  }, [snapshotRecord]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoadingProfile(false);
      return;
    }
    let active = true;
    setLoadingProfile(true);
    fetchProfile()
      .then((p) => {
        if (active) setProfile(p);
      })
      .catch(() => {
        // Non-blocking: calculator still works with standard defaults
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-8">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="max-w-2xl space-y-2">
          {user && (
            <p className="text-xs font-medium text-cyan-300">
              {t.dashboard.kickerPrefix} · {profile?.full_name || user.email}
            </p>
          )}
          <h1 className="font-display text-3xl font-bold text-slate-50">
            {t.calculator.pageTitle}
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            {t.calculator.pageSubtitle}
          </p>
        </div>

        {user && (
          <Link
            to="/profile"
            className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
          >
            {t.dashboard.viewHistoryBtn}
          </Link>
        )}
      </div>

      {loadingProfile ? (
        <div className="rounded-xl border border-slate-800 bg-[#0E1730] p-8 space-y-4">
          <div className="h-5 w-48 rounded bg-slate-800" />
          <div className="h-64 rounded-lg bg-slate-800/50" />
        </div>
      ) : (
        <CalculatorWorkspace
          initialCalculation={initialCalc}
          defaultTariffPerKl={profile?.water_tariff_per_kl ?? 2.5}
          defaultHouseholdSize={profile?.household_size ?? 3}
          defaultLocation={profile?.location_name || ''}
          allowSave={true}
        />
      )}
    </div>
  );
}
