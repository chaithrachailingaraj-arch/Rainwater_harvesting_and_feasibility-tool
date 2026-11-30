"""
Deterministic rainwater harvesting feasibility calculations and validation.

Formula:
    Gross collection (litres) = roof_area (m^2) * rainfall (mm) * runoff_coefficient
    (1 mm of rain over 1 m^2 equals exactly 1 litre of water.)

System loss assumption:
    Default 15% (0.15) accounts for first-flush diversion (initial dusty roof runoff),
    gutter splash/overflow during peak cloudbursts, and filter screen loss.
    Usable collection (litres) = Gross collection * (1 - system_loss_rate)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List

MONTH_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]

ROOF_MATERIALS: Dict[str, Dict[str, Any]] = {
    "metal_sheet": {
        "label": "Corrugated / Standing-Seam Metal",
        "runoff_coefficient": 0.90,
        "water_quality_note": "Smooth non-porous surface; high yield and low sediment.",
        "maintenance_note": "Inspect fasteners and leaf screens twice yearly.",
    },
    "slate": {
        "label": "Natural Slate / Glazed Tile",
        "runoff_coefficient": 0.85,
        "water_quality_note": "Low porosity with good runoff efficiency.",
        "maintenance_note": "Check moss growth in shaded valleys.",
    },
    "clay_tile": {
        "label": "Clay / Terracotta Tile",
        "runoff_coefficient": 0.80,
        "water_quality_note": "Moderate absorption on unglazed tiles; use first-flush diverter.",
        "maintenance_note": "Clear tile channels before monsoon/wet season.",
    },
    "concrete": {
        "label": "Flat / Reinforced Concrete",
        "runoff_coefficient": 0.75,
        "water_quality_note": "Rough texture retains initial moisture and dust; filtration essential.",
        "maintenance_note": "Scrub scupper drains and inspect waterproofing membrane.",
    },
    "asphalt_shingle": {
        "label": "Asphalt / Bitumen Shingle",
        "runoff_coefficient": 0.70,
        "water_quality_note": "Granule shedding requires fine mesh pre-filtration; best for non-potable uses.",
        "maintenance_note": "Empty sediment trap and replace cartridge filters regularly.",
    },
    "green_roof": {
        "label": "Extensive Vegetated / Green Roof",
        "runoff_coefficient": 0.40,
        "water_quality_note": "Substrate absorbs significant rainfall; residual runoff is nutrient-rich for irrigation.",
        "maintenance_note": "Inspect root barriers and outlet strainers seasonally.",
    },
}

STANDARD_TANK_SIZES_L = [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000]
DEFAULT_SYSTEM_LOSS_RATE = 0.15


class ValidationError(ValueError):
    """Raised when calculation inputs fail bounds or schema validation."""


def _require_float(data: Dict[str, Any], key: str, min_val: float, max_val: float) -> float:
    if key not in data or data[key] is None:
        raise ValidationError(f"Missing required field: '{key}'.")
    try:
        val = float(data[key])
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"Field '{key}' must be a valid number.") from exc
    if not (min_val <= val <= max_val):
        raise ValidationError(f"Field '{key}' must be between {min_val} and {max_val}.")
    return val


def validate_and_calculate(payload: Dict[str, Any]) -> Dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValidationError("Request payload must be a JSON object.")

    location_name = str(payload.get("location_name", "")).strip()
    if not location_name or len(location_name) > 180:
        raise ValidationError("Field 'location_name' is required and must be 1–180 characters.")

    roof_length_m = _require_float(payload, "roof_length_m", 0.5, 500.0)
    roof_width_m = _require_float(payload, "roof_width_m", 0.5, 500.0)
    roof_area_m2 = round(roof_length_m * roof_width_m, 2)

    roof_material = str(payload.get("roof_material", "metal_sheet")).strip().lower()
    if roof_material not in ROOF_MATERIALS:
        allowed = ", ".join(ROOF_MATERIALS.keys())
        raise ValidationError(f"Unsupported roof_material '{roof_material}'. Allowed: {allowed}.")

    material_info = ROOF_MATERIALS[roof_material]
    runoff_coefficient = float(material_info["runoff_coefficient"])

    system_loss_rate = float(payload.get("system_loss_rate", DEFAULT_SYSTEM_LOSS_RATE))
    if not (0.0 <= system_loss_rate <= 0.50):
        raise ValidationError("Field 'system_loss_rate' must be between 0.0 and 0.50.")

    household_demand_l_day = _require_float(payload, "household_demand_l_day", 10.0, 100000.0)
    water_tariff_per_kl = float(payload.get("water_tariff_per_kl", 2.50))
    if not (0.0 <= water_tariff_per_kl <= 100.0):
        raise ValidationError("Field 'water_tariff_per_kl' must be between 0 and 100.")

    raw_monthly = payload.get("monthly_rainfall_mm")
    monthly_rainfall_mm: List[float] = []

    if raw_monthly is not None:
        if not isinstance(raw_monthly, list) or len(raw_monthly) != 12:
            raise ValidationError("Field 'monthly_rainfall_mm' must be an array of 12 monthly numbers (mm).")
        for idx, item in enumerate(raw_monthly):
            try:
                mm = float(item)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Monthly rainfall at index {idx} must be numeric.") from exc
            if not (0.0 <= mm <= 3000.0):
                raise ValidationError(f"Monthly rainfall at month {idx + 1} must be between 0 and 3000 mm.")
            monthly_rainfall_mm.append(round(mm, 2))
        annual_rainfall_mm = round(sum(monthly_rainfall_mm), 2)
    else:
        annual_rainfall_mm = round(_require_float(payload, "annual_rainfall_mm", 0.0, 15000.0), 2)
        even_month = round(annual_rainfall_mm / 12.0, 2)
        monthly_rainfall_mm = [even_month] * 12

    # Core engineering calculation
    gross_collection_l = round(roof_area_m2 * annual_rainfall_mm * runoff_coefficient, 2)
    usable_collection_l = round(gross_collection_l * (1.0 - system_loss_rate), 2)
    avg_daily_collection_l = round(usable_collection_l / 365.0, 2)
    annual_demand_l = round(household_demand_l_day * 365.0, 2)
    demand_coverage_pct = round(min(100.0, (usable_collection_l / annual_demand_l) * 100.0), 1) if annual_demand_l > 0 else 0.0

    # Monthly breakdown
    monthly_breakdown = []
    for i, rain_mm in enumerate(monthly_rainfall_mm):
        m_gross = round(roof_area_m2 * rain_mm * runoff_coefficient, 2)
        m_usable = round(m_gross * (1.0 - system_loss_rate), 2)
        m_demand = round(household_demand_l_day * 30.4, 2)
        monthly_breakdown.append({
            "month": MONTH_NAMES[i],
            "rainfall_mm": rain_mm,
            "gross_litres": m_gross,
            "usable_litres": m_usable,
            "demand_litres": m_demand,
        })

    # Tank sizing recommendation:
    # Target 21-day dry-period buffer of household demand, capped sensibly by 35% of annual usable yield
    buffer_target_l = household_demand_l_day * 21.0
    yield_cap_l = max(1000.0, usable_collection_l * 0.35)
    raw_tank_target_l = min(buffer_target_l, yield_cap_l) if usable_collection_l > 0 else 1000.0
    recommended_tank_l = next(
        (size for size in STANDARD_TANK_SIZES_L if size >= raw_tank_target_l),
        STANDARD_TANK_SIZES_L[-1],
    )

    # Harvesting method recommendation
    if annual_rainfall_mm < 350:
        harvesting_method = (
            "Surface-to-Sump Recharge & Compact Cistern: Low annual rainfall favors pairing a compact "
            "buffer tank for garden irrigation with an overflow percolation pit to replenish local groundwater."
        )
    elif recommended_tank_l <= 5000:
        harvesting_method = (
            "Above-Ground Modular Cistern + First-Flush Diverter: Ideal for residential roofs with gutters, "
            "leaf-screen mesh, a vertical first-flush standpipe, and gravity or booster pump distribution."
        )
    else:
        harvesting_method = (
            "Dual-Stage Cistern + Vortex Pre-Filter & Overflow Recharge Well: High catchment yield benefits "
            "from an underground or multi-tank storage array plus a recharge bore for monsoon peak overflow."
        )

    # Indicative cost breakdown (USD benchmark estimate; clearly labeled indicative)
    gutter_cost = round((roof_length_m + roof_width_m) * 2.0 * 14.0, 2)
    filtration_cost = 260.0 if recommended_tank_l <= 5000 else 540.0
    tank_cost = round(recommended_tank_l * 0.24, 2)
    plumbing_install_cost = 420.0 if recommended_tank_l <= 5000 else 950.0
    indicative_cost = round(gutter_cost + filtration_cost + tank_cost + plumbing_install_cost, 2)

    usable_kl = usable_collection_l / 1000.0
    estimated_annual_savings = round(min(usable_kl, annual_demand_l / 1000.0) * water_tariff_per_kl, 2)
    payback_years = round(indicative_cost / estimated_annual_savings, 1) if estimated_annual_savings > 0 else None

    # Roof material comparison across all supported roof types using same roof & rainfall
    material_comparison = []
    for key, info in ROOF_MATERIALS.items():
        coeff = float(info["runoff_coefficient"])
        m_gross = round(roof_area_m2 * annual_rainfall_mm * coeff, 2)
        m_usable = round(m_gross * (1.0 - system_loss_rate), 2)
        material_comparison.append({
            "material_key": key,
            "label": info["label"],
            "runoff_coefficient": coeff,
            "gross_collection_l": m_gross,
            "usable_collection_l": m_usable,
            "is_selected": key == roof_material,
        })

    return {
        "location_name": location_name,
        "latitude": payload.get("latitude"),
        "longitude": payload.get("longitude"),
        "rainfall_source": str(payload.get("rainfall_source", "Manual user entry")),
        "rainfall_period": str(payload.get("rainfall_period", "User-provided annual distribution")),
        "rainfall_unit": "mm",
        "is_manual_rainfall": bool(payload.get("is_manual_rainfall", False)),
        "roof_length_m": roof_length_m,
        "roof_width_m": roof_width_m,
        "roof_area_m2": roof_area_m2,
        "roof_material": roof_material,
        "roof_material_label": material_info["label"],
        "runoff_coefficient": runoff_coefficient,
        "system_loss_rate": system_loss_rate,
        "annual_rainfall_mm": annual_rainfall_mm,
        "monthly_rainfall_mm": monthly_rainfall_mm,
        "household_demand_l_day": household_demand_l_day,
        "annual_demand_l": annual_demand_l,
        "gross_collection_l": gross_collection_l,
        "usable_collection_l": usable_collection_l,
        "avg_daily_collection_l": avg_daily_collection_l,
        "demand_coverage_pct": demand_coverage_pct,
        "recommended_tank_l": recommended_tank_l,
        "harvesting_method": harvesting_method,
        "indicative_cost": indicative_cost,
        "estimated_annual_savings": estimated_annual_savings,
        "estimated_payback_years": payback_years,
        "monthly_breakdown": monthly_breakdown,
        "material_comparison": material_comparison,
        "assumptions": {
            "formula": "Gross Collection (L) = Roof Area (m²) × Rainfall (mm) × Runoff Coefficient",
            "system_loss_explanation": (
                f"{int(round(system_loss_rate * 100))}% system loss deducted for first-flush roof washing, "
                "gutter splash/overflow during heavy storms, and pre-filter screen losses."
            ),
            "tank_sizing_basis": "Sized for up to a 21-day household demand reserve capped at 35% of annual usable yield.",
            "cost_disclaimer": "Indicative equipment & installation estimate in USD; local labor, plumbing, and tank materials vary.",
            "water_quality_note": material_info["water_quality_note"],
        },
    }
