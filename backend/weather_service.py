"""
Location geocoding and historical rainfall lookup service.
Uses Open-Meteo Geocoding API & Open-Meteo Historical Weather Archive API (ERA5),
returning real observed historical precipitation totals with exact source and date-range metadata.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, Dict, List, Optional
import requests

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
REQUEST_TIMEOUT_SEC = 12


class LocationNotFoundError(Exception):
    """Raised when geocoding yields no matching location."""


class WeatherProviderError(Exception):
    """Raised when the upstream weather or geocoding provider fails or times out."""


def geocode_location(query: str, count: int = 5) -> List[Dict[str, Any]]:
    cleaned = query.strip()
    if len(cleaned) < 2 or len(cleaned) > 120:
        raise ValueError("Location query must be between 2 and 120 characters.")

    try:
        resp = requests.get(
            GEOCODING_URL,
            params={"name": cleaned, "count": min(max(count, 1), 10), "language": "en", "format": "json"},
            timeout=REQUEST_TIMEOUT_SEC,
        )
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as exc:
        raise WeatherProviderError(f"Geocoding service unreachable: {exc}") from exc

    results = data.get("results") or []
    if not results:
        raise LocationNotFoundError(f"No matching locations found for '{cleaned}'.")

    formatted = []
    for item in results:
        parts = [item.get("name"), item.get("admin1"), item.get("country")]
        display_name = ", ".join([p for p in parts if p])
        formatted.append({
            "id": item.get("id"),
            "name": item.get("name"),
            "admin1": item.get("admin1") or "",
            "country": item.get("country") or "",
            "display_name": display_name,
            "latitude": item.get("latitude"),
            "longitude": item.get("longitude"),
            "timezone": item.get("timezone") or "UTC",
        })
    return formatted


def fetch_historical_rainfall(
    lat: float,
    lon: float,
    year: Optional[int] = None,
    start_year: Optional[int] = None,
    end_year: Optional[int] = None,
) -> Dict[str, Any]:
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise ValueError("Latitude must be in [-90, 90] and longitude in [-180, 180].")

    # Default to 1990-2025 climate average (clamped to completed calendar years) unless a single year is specified
    today = dt.date.today()
    if start_year is not None or end_year is not None:
        s_year = start_year if start_year is not None else 1990
        e_year = end_year if end_year is not None else min(2025, today.year - 1)
    elif year is not None:
        s_year = year
        e_year = year
    else:
        s_year = 1990
        e_year = min(2025, today.year - 1)

    if s_year < 1950 or e_year >= today.year or s_year > e_year:
        raise ValueError(
            f"Historical range must fall within completed calendar years 1950-{today.year - 1}."
        )

    start_date = f"{s_year}-01-01"
    end_date = f"{e_year}-12-31"
    is_multi_year = e_year > s_year

    try:
        resp = requests.get(
            ARCHIVE_URL,
            params={
                "latitude": round(lat, 4),
                "longitude": round(lon, 4),
                "start_date": start_date,
                "end_date": end_date,
                "daily": "precipitation_sum",
                "timezone": "UTC",
            },
            timeout=25,
        )
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as exc:
        raise WeatherProviderError(f"Historical rainfall provider error: {exc}") from exc

    daily = data.get("daily") or {}
    times = daily.get("time") or []
    precip = daily.get("precipitation_sum") or []

    if not times or len(times) != len(precip):
        raise WeatherProviderError("Historical rainfall provider returned incomplete daily series.")

    monthly_totals = [0.0] * 12
    month_years: List[set[str]] = [set() for _ in range(12)]
    all_years: set[str] = set()
    valid_days = 0
    for date_str, val in zip(times, precip):
        if val is None:
            continue
        year_str, month_str, _ = date_str.split("-")
        month_idx = int(month_str) - 1
        monthly_totals[month_idx] += float(val)
        month_years[month_idx].add(year_str)
        all_years.add(year_str)
        valid_days += 1

    if valid_days == 0:
        raise WeatherProviderError("No valid historical precipitation observations were available for this coordinate.")

    years_observed = max(1, len(all_years))
    monthly_rounded = [
        round(monthly_totals[i] / (max(1, len(month_years[i])) if is_multi_year else 1), 1)
        for i in range(12)
    ]
    annual_total = round(sum(monthly_rounded), 1)

    return {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "year": e_year,
        "start_year": s_year,
        "end_year": e_year,
        "years_observed": years_observed,
        "is_multi_year_average": is_multi_year,
        "start_date": start_date,
        "end_date": end_date,
        "period_label": (
            f"{s_year}-{e_year} ({years_observed}-Year Historical Mean)"
            if is_multi_year
            else f"{start_date} to {end_date} (Observed Calendar Year {e_year})"
        ),
        "source": (
            f"Open-Meteo Historical Weather Archive (ERA5 Reanalysis, {s_year}-{e_year} Average)"
            if is_multi_year
            else "Open-Meteo Historical Weather Archive (ERA5 Reanalysis)"
        ),
        "units": "mm",
        "valid_days": valid_days,
        "monthly_rainfall_mm": monthly_rounded,
        "annual_rainfall_mm": annual_total,
    }
