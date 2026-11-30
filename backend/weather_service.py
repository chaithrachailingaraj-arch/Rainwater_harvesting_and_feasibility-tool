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


def fetch_historical_rainfall(lat: float, lon: float, year: Optional[int] = None) -> Dict[str, Any]:
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise ValueError("Latitude must be in [-90, 90] and longitude in [-180, 180].")

    # Default to the most recently completed full calendar year so we never label partial/future data as historical annual totals
    today = dt.date.today()
    target_year = year if year is not None else (today.year - 1)
    if target_year < 1950 or target_year >= today.year:
        raise ValueError(f"Historical year must be between 1950 and {today.year - 1} (complete historical calendar years only).")

    start_date = f"{target_year}-01-01"
    end_date = f"{target_year}-12-31"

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
            timeout=REQUEST_TIMEOUT_SEC,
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
    valid_days = 0
    for date_str, val in zip(times, precip):
        if val is None:
            continue
        month_idx = int(date_str.split("-")[1]) - 1
        monthly_totals[month_idx] += float(val)
        valid_days += 1

    if valid_days == 0:
        raise WeatherProviderError("No valid historical precipitation observations were available for this coordinate.")

    monthly_rounded = [round(x, 1) for x in monthly_totals]
    annual_total = round(sum(monthly_rounded), 1)

    return {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "year": target_year,
        "start_date": start_date,
        "end_date": end_date,
        "period_label": f"{start_date} to {end_date} (Observed Calendar Year {target_year})",
        "source": "Open-Meteo Historical Weather Archive (ERA5 Reanalysis)",
        "units": "mm",
        "valid_days": valid_days,
        "monthly_rainfall_mm": monthly_rounded,
        "annual_rainfall_mm": annual_total,
    }
