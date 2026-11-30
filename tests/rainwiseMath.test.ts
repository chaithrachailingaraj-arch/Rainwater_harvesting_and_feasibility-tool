import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAndCalculate, ValidationError } from '../src/lib/rainwiseMath.ts';

test('calculates gross and usable collection accurately', () => {
  const result = validateAndCalculate({
    location_name: 'Portland, Oregon',
    roof_length_m: 12,
    roof_width_m: 10,
    roof_material: 'metal_sheet',
    annual_rainfall_mm: 1000,
    household_demand_l_day: 300,
    water_tariff_per_kl: 3.0,
  });

  assert.equal(result.roof_area_m2, 120);
  assert.equal(result.runoff_coefficient, 0.9);
  assert.equal(result.gross_collection_l, 108000);
  assert.equal(result.usable_collection_l, 91800);
  assert.equal(result.monthly_breakdown.length, 12);
  assert.equal(result.material_comparison.length, 6);
});

test('aggregates monthly rainfall totals when provided', () => {
  const monthly = [100, 80, 60, 40, 20, 10, 10, 20, 40, 80, 120, 120];
  const result = validateAndCalculate({
    location_name: 'Austin, Texas',
    roof_length_m: 10,
    roof_width_m: 10,
    roof_material: 'concrete',
    monthly_rainfall_mm: monthly,
    household_demand_l_day: 250,
  });

  assert.equal(result.annual_rainfall_mm, 700);
  assert.equal(result.gross_collection_l, 52500);
  assert.equal(result.usable_collection_l, 44625);
});

test('rejects invalid roof dimensions and unknown roof materials', () => {
  assert.throws(
    () =>
      validateAndCalculate({
        location_name: 'Test',
        roof_length_m: -4,
        roof_width_m: 10,
        roof_material: 'metal_sheet',
        annual_rainfall_mm: 800,
        household_demand_l_day: 200,
      }),
    ValidationError,
  );

  assert.throws(
    () =>
      validateAndCalculate({
        location_name: 'Test',
        roof_length_m: 10,
        roof_width_m: 10,
        roof_material: 'metal_sheet',
        monthly_rainfall_mm: [10, 20],
        household_demand_l_day: 200,
      }),
    ValidationError,
  );
});
