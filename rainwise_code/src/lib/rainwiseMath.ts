export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export type RoofMaterialKey =
  | 'metal_sheet'
  | 'slate'
  | 'clay_tile'
  | 'concrete'
  | 'asphalt_shingle'
  | 'green_roof';

export interface RoofMaterialSpec {
  label: string;
  runoff_coefficient: number;
  water_quality_note: string;
  maintenance_note: string;
  colorHex: string;
  roughness: number;
  metalness: number;
}

export const ROOF_MATERIALS: Record<RoofMaterialKey, RoofMaterialSpec> = {
  metal_sheet: {
    label: 'Corrugated / Standing-Seam Metal',
    runoff_coefficient: 0.90,
    water_quality_note: 'Smooth non-porous surface; high yield and low sediment.',
    maintenance_note: 'Inspect fasteners and leaf screens twice yearly.',
    colorHex: '#4b6584',
    roughness: 0.32,
    metalness: 0.78,
  },
  slate: {
    label: 'Natural Slate / Glazed Tile',
    runoff_coefficient: 0.85,
    water_quality_note: 'Low porosity with strong runoff efficiency.',
    maintenance_note: 'Check moss growth in shaded roof valleys.',
    colorHex: '#334155',
    roughness: 0.56,
    metalness: 0.12,
  },
  clay_tile: {
    label: 'Clay / Terracotta Tile',
    runoff_coefficient: 0.80,
    water_quality_note: 'Moderate absorption on unglazed tiles; pair with first-flush diverter.',
    maintenance_note: 'Clear tile channels before peak wet season.',
    colorHex: '#9a4f38',
    roughness: 0.76,
    metalness: 0.04,
  },
  concrete: {
    label: 'Flat / Reinforced Concrete',
    runoff_coefficient: 0.75,
    water_quality_note: 'Textured surface retains initial dust; multi-stage filtration recommended.',
    maintenance_note: 'Scrub scupper drains and check waterproofing membrane.',
    colorHex: '#64748b',
    roughness: 0.88,
    metalness: 0.02,
  },
  asphalt_shingle: {
    label: 'Asphalt / Bitumen Shingle',
    runoff_coefficient: 0.70,
    water_quality_note: 'Granule shedding requires fine sediment pre-filtration; suited for non-potable uses.',
    maintenance_note: 'Empty sediment trap and replace cartridge filters regularly.',
    colorHex: '#27303f',
    roughness: 0.92,
    metalness: 0.04,
  },
  green_roof: {
    label: 'Extensive Vegetated / Green Roof',
    runoff_coefficient: 0.40,
    water_quality_note: 'Growing medium absorbs rainfall; residual runoff is best for irrigation.',
    maintenance_note: 'Inspect root barriers and outlet strainers seasonally.',
    colorHex: '#2d5a4c',
    roughness: 0.95,
    metalness: 0.0,
  },
};

export const STANDARD_TANK_SIZES_L = [
  1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000,
] as const;

export const STANDARD_TANKER_SIZES_L = [2000, 5000, 10000, 12000, 15000] as const;

export const DEFAULT_SYSTEM_LOSS_RATE = 0.15;
export const DEFAULT_TANKER_CAPACITY_L = 5000;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export interface YearlyRainfallPoint {
  year: number;
  annual_mm: number;
}

export interface YearlyBreakdownPoint {
  year: number;
  rainfall_mm: number;
  gross_litres: number;
  usable_litres: number;
}

export interface CalculationInput {
  location_name: string;
  latitude?: number | null;
  longitude?: number | null;
  rainfall_source?: string;
  rainfall_period?: string;
  is_manual_rainfall?: boolean;
  roof_length_m: number;
  roof_width_m: number;
  roof_material: RoofMaterialKey;
  water_tanker_capacity_l?: number;
  household_demand_l_day: number;
  monthly_rainfall_mm?: number[];
  annual_rainfall_mm?: number;
  yearly_rainfall_mm?: YearlyRainfallPoint[];
}

export interface MonthlyBreakdownPoint {
  month: string;
  rainfall_mm: number;
  gross_litres: number;
  usable_litres: number;
  demand_litres: number;
}

export interface MaterialComparisonRow {
  material_key: RoofMaterialKey;
  label: string;
  runoff_coefficient: number;
  gross_collection_l: number;
  usable_collection_l: number;
  is_selected: boolean;
}

export interface CalculationResult {
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  rainfall_source: string;
  rainfall_period: string;
  rainfall_unit: 'mm';
  is_manual_rainfall: boolean;
  roof_length_m: number;
  roof_width_m: number;
  roof_area_m2: number;
  roof_material: RoofMaterialKey;
  roof_material_label: string;
  runoff_coefficient: number;
  system_loss_rate: number;
  annual_rainfall_mm: number;
  monthly_rainfall_mm: number[];
  household_demand_l_day: number;
  annual_demand_l: number;
  gross_collection_l: number;
  usable_collection_l: number;
  avg_daily_collection_l: number;
  demand_coverage_pct: number;
  recommended_tank_l: number;
  water_tanker_capacity_l: number;
  annual_tanker_loads_saved: number;
  tanker_suggestion_text: string;
  harvesting_method: string;
  indicative_cost: number;
  monthly_breakdown: MonthlyBreakdownPoint[];
  yearly_breakdown?: YearlyBreakdownPoint[];
  cumulative_rainfall_all_years_mm?: number;
  cumulative_usable_all_years_l?: number;
  material_comparison: MaterialComparisonRow[];
  assumptions: {
    formula: string;
    system_loss_explanation: string;
    tank_sizing_basis: string;
    cost_disclaimer: string;
    water_quality_note: string;
    tanker_suggestion: string;
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function validateAndCalculate(input: CalculationInput): CalculationResult {
  const locationName = String(input.location_name || '').trim();
  if (!locationName || locationName.length > 180) {
    throw new ValidationError('Location name is required and must be 1–180 characters.');
  }

  const roofLength = Number(input.roof_length_m);
  const roofWidth = Number(input.roof_width_m);
  if (!Number.isFinite(roofLength) || roofLength < 0.5 || roofLength > 500) {
    throw new ValidationError('Roof length must be between 0.5 m and 500 m.');
  }
  if (!Number.isFinite(roofWidth) || roofWidth < 0.5 || roofWidth > 500) {
    throw new ValidationError('Roof width must be between 0.5 m and 500 m.');
  }

  const roofMaterial = input.roof_material;
  if (!(roofMaterial in ROOF_MATERIALS)) {
    throw new ValidationError(`Unsupported roof material: ${roofMaterial}`);
  }
  const matSpec = ROOF_MATERIALS[roofMaterial];
  const runoffCoeff = matSpec.runoff_coefficient;

  const systemLossRate = DEFAULT_SYSTEM_LOSS_RATE;

  const householdDemand = Number(input.household_demand_l_day);
  if (!Number.isFinite(householdDemand) || householdDemand < 10 || householdDemand > 100000) {
    throw new ValidationError('Household water demand must be between 10 and 100,000 L/day.');
  }

  const tankerCapacity =
    input.water_tanker_capacity_l !== undefined && Number.isFinite(input.water_tanker_capacity_l)
      ? Number(input.water_tanker_capacity_l)
      : DEFAULT_TANKER_CAPACITY_L;
  if (tankerCapacity < 500 || tankerCapacity > 100000) {
    throw new ValidationError('Water tanker capacity must be between 500 and 100,000 Litres.');
  }

  let monthlyRainfall: number[] = [];
  let annualRainfall = 0;

  if (Array.isArray(input.monthly_rainfall_mm)) {
    if (input.monthly_rainfall_mm.length !== 12) {
      throw new ValidationError('Monthly rainfall array must contain exactly 12 monthly totals.');
    }
    monthlyRainfall = input.monthly_rainfall_mm.map((v, i) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 3000) {
        throw new ValidationError(`Month ${i + 1} rainfall must be between 0 and 3000 mm.`);
      }
      return round2(n);
    });
    annualRainfall = round2(monthlyRainfall.reduce((a, b) => a + b, 0));
  } else {
    const rawAnnual = Number(input.annual_rainfall_mm);
    if (!Number.isFinite(rawAnnual) || rawAnnual < 0 || rawAnnual > 15000) {
      throw new ValidationError('Annual rainfall must be between 0 and 15,000 mm.');
    }
    annualRainfall = round2(rawAnnual);
    const evenMonth = round2(annualRainfall / 12);
    monthlyRainfall = new Array(12).fill(evenMonth);
  }

  const roofArea = round2(roofLength * roofWidth);
  const grossCollection = round2(roofArea * annualRainfall * runoffCoeff);
  const usableCollection = round2(grossCollection * (1 - systemLossRate));
  const avgDailyCollection = round2(usableCollection / 365);
  const annualDemand = round2(householdDemand * 365);
  const demandCoveragePct =
    annualDemand > 0 ? Math.round(Math.min(100, (usableCollection / annualDemand) * 100) * 10) / 10 : 0;

  const monthlyBreakdown: MonthlyBreakdownPoint[] = monthlyRainfall.map((rainMm, i) => {
    const mGross = round2(roofArea * rainMm * runoffCoeff);
    const mUsable = round2(mGross * (1 - systemLossRate));
    const mDemand = round2(householdDemand * 30.4);
    return {
      month: MONTH_NAMES[i],
      rainfall_mm: rainMm,
      gross_litres: mGross,
      usable_litres: mUsable,
      demand_litres: mDemand,
    };
  });

  const bufferTarget = householdDemand * 21;
  const yieldCap = Math.max(1000, usableCollection * 0.35);
  const rawTankTarget = usableCollection > 0 ? Math.min(bufferTarget, yieldCap) : 1000;
  const recommendedTank =
    STANDARD_TANK_SIZES_L.find((s) => s >= rawTankTarget) ?? STANDARD_TANK_SIZES_L[STANDARD_TANK_SIZES_L.length - 1];

  const annualTankerLoadsSaved = round2(usableCollection / tankerCapacity);

  let tankerSuggestionText = '';
  if (annualRainfall < 400) {
    tankerSuggestionText = `Low-Rainfall Climate Suggestion: With annual rainfall at ${annualRainfall} mm, a compact ${recommendedTank.toLocaleString()}L cistern paired with surface recharge matches your catchment yield, saving approximately ${annualTankerLoadsSaved} tanker loads (${tankerCapacity.toLocaleString()}L each) of water annually.`;
  } else if (annualRainfall <= 1200) {
    tankerSuggestionText = `Optimal Occupying Storage Suggestion: Based on your ${annualRainfall} mm annual rainfall and catchment footprint, a ${recommendedTank.toLocaleString()}L storage cistern is the optimal occupying capacity—saving the equivalent of ~${annualTankerLoadsSaved} water tanker loads (${tankerCapacity.toLocaleString()}L each) every year.`;
  } else {
    tankerSuggestionText = `High-Yield Monsoon Suggestion: Heavy annual precipitation (${annualRainfall} mm) favors a robust ${recommendedTank.toLocaleString()}L storage array with an overflow recharge well, yielding ~${annualTankerLoadsSaved} water tanker loads (${tankerCapacity.toLocaleString()}L each) of annual usable water.`;
  }

  let harvestingMethod = '';
  if (annualRainfall < 350) {
    harvestingMethod =
      'Surface-to-Sump Recharge & Compact Cistern: Low annual rainfall favors pairing a compact buffer tank for garden irrigation with an overflow percolation pit to replenish local groundwater.';
  } else if (recommendedTank <= 5000) {
    harvestingMethod =
      'Above-Ground Modular Cistern + First-Flush Diverter: Ideal for residential roofs with gutters, leaf-screen mesh, a vertical first-flush standpipe, and gravity or booster pump distribution.';
  } else {
    harvestingMethod =
      'Dual-Stage Cistern + Vortex Pre-Filter & Overflow Recharge Well: High catchment yield benefits from an underground or multi-tank storage array plus a recharge bore for peak storm overflow.';
  }

  const gutterCost = round2((roofLength + roofWidth) * 2 * 14);
  const filtrationCost = recommendedTank <= 5000 ? 260 : 540;
  const tankCost = round2(recommendedTank * 0.24);
  const plumbingInstallCost = recommendedTank <= 5000 ? 420 : 950;
  const indicativeCost = round2(gutterCost + filtrationCost + tankCost + plumbingInstallCost);

  const materialComparison: MaterialComparisonRow[] = (
    Object.entries(ROOF_MATERIALS) as Array<[RoofMaterialKey, RoofMaterialSpec]>
  ).map(([key, spec]) => {
    const mGross = round2(roofArea * annualRainfall * spec.runoff_coefficient);
    const mUsable = round2(mGross * (1 - systemLossRate));
    return {
      material_key: key,
      label: spec.label,
      runoff_coefficient: spec.runoff_coefficient,
      gross_collection_l: mGross,
      usable_collection_l: mUsable,
      is_selected: key === roofMaterial,
    };
  });

  const yearlyBreakdown: YearlyBreakdownPoint[] | undefined = Array.isArray(input.yearly_rainfall_mm)
    ? input.yearly_rainfall_mm
        .filter((y) => y && Number.isInteger(Number(y.year)) && Number.isFinite(Number(y.annual_mm)))
        .map((y) => {
          const rMm = round2(Math.max(0, Number(y.annual_mm)));
          const yGross = round2(roofArea * rMm * runoffCoeff);
          const yUsable = round2(yGross * (1 - systemLossRate));
          return {
            year: Number(y.year),
            rainfall_mm: rMm,
            gross_litres: yGross,
            usable_litres: yUsable,
          };
        })
    : undefined;

  const cumulativeRainAllYears =
    yearlyBreakdown && yearlyBreakdown.length > 0
      ? round2(yearlyBreakdown.reduce((sum, item) => sum + item.rainfall_mm, 0))
      : undefined;
  const cumulativeUsableAllYears =
    yearlyBreakdown && yearlyBreakdown.length > 0
      ? round2(yearlyBreakdown.reduce((sum, item) => sum + item.usable_litres, 0))
      : undefined;

  return {
    location_name: locationName,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    rainfall_source: input.rainfall_source || 'Manual user entry',
    rainfall_period: input.rainfall_period || 'User-provided annual distribution',
    rainfall_unit: 'mm',
    is_manual_rainfall: Boolean(input.is_manual_rainfall),
    roof_length_m: roofLength,
    roof_width_m: roofWidth,
    roof_area_m2: roofArea,
    roof_material: roofMaterial,
    roof_material_label: matSpec.label,
    runoff_coefficient: runoffCoeff,
    system_loss_rate: systemLossRate,
    annual_rainfall_mm: annualRainfall,
    monthly_rainfall_mm: monthlyRainfall,
    household_demand_l_day: householdDemand,
    annual_demand_l: annualDemand,
    gross_collection_l: grossCollection,
    usable_collection_l: usableCollection,
    avg_daily_collection_l: avgDailyCollection,
    demand_coverage_pct: demandCoveragePct,
    recommended_tank_l: recommendedTank,
    water_tanker_capacity_l: tankerCapacity,
    annual_tanker_loads_saved: annualTankerLoadsSaved,
    tanker_suggestion_text: tankerSuggestionText,
    harvesting_method: harvestingMethod,
    indicative_cost: indicativeCost,
    monthly_breakdown: monthlyBreakdown,
    yearly_breakdown: yearlyBreakdown,
    cumulative_rainfall_all_years_mm: cumulativeRainAllYears,
    cumulative_usable_all_years_l: cumulativeUsableAllYears,
    material_comparison: materialComparison,
    assumptions: {
      formula: 'Gross Collection (L) = Roof Area (m²) × Rainfall (mm) × Runoff Coefficient',
      system_loss_explanation: '15% system loss deducted for first-flush roof washing, gutter splash/overflow, and pre-filter screen losses.',
      tank_sizing_basis: 'Sized for up to a 21-day household demand reserve capped at 35% of annual usable yield.',
      cost_disclaimer: 'Indicative equipment & installation estimate in USD; local labor and plumbing materials vary.',
      water_quality_note: matSpec.water_quality_note,
      tanker_suggestion: tankerSuggestionText,
    },
  };
}
