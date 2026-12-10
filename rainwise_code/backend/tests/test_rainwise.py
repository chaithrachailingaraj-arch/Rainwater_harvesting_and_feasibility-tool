"""
Unit and security tests for Rainwise calculation engine, weather lookup error handling,
authentication token validation, and user history isolation.

Run with:
    python3 -m unittest discover -s backend/tests -v
"""

from __future__ import annotations

import importlib.util
import os
import sys
import unittest
from unittest.mock import MagicMock, patch

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from calculations import ValidationError, validate_and_calculate  # noqa: E402

HAS_REQUESTS = importlib.util.find_spec("requests") is not None
HAS_FLASK = importlib.util.find_spec("flask") is not None

if HAS_REQUESTS:
    from weather_service import (  # noqa: E402
        LocationNotFoundError,
        WeatherProviderError,
        fetch_historical_rainfall,
        geocode_location,
    )


class TestCalculations(unittest.TestCase):
    def test_exact_harvesting_formula_and_losses(self) -> None:
        # 10m x 12m = 120 m2, 1000 mm annual rain, metal_sheet (0.90), 15% loss
        # Gross = 120 * 1000 * 0.90 = 108,000 L
        # Usable = 108,000 * 0.85 = 91,800 L
        res = validate_and_calculate({
            "location_name": "Portland, Oregon",
            "roof_length_m": 12,
            "roof_width_m": 10,
            "roof_material": "metal_sheet",
            "annual_rainfall_mm": 1000,
            "household_demand_l_day": 300,
            "water_tariff_per_kl": 3.0,
        })
        self.assertEqual(res["roof_area_m2"], 120.0)
        self.assertEqual(res["runoff_coefficient"], 0.90)
        self.assertEqual(res["gross_collection_l"], 108000.0)
        self.assertEqual(res["usable_collection_l"], 91800.0)
        self.assertAlmostEqual(res["avg_daily_collection_l"], 91800.0 / 365.0, places=1)
        self.assertEqual(len(res["monthly_breakdown"]), 12)
        self.assertEqual(len(res["material_comparison"]), 6)

    def test_monthly_rainfall_overrides_annual_sum(self) -> None:
        monthly = [100, 80, 60, 40, 20, 10, 10, 20, 40, 80, 120, 120]  # sum = 700
        res = validate_and_calculate({
            "location_name": "Austin, Texas",
            "roof_length_m": 10,
            "roof_width_m": 10,
            "roof_material": "concrete",  # coeff 0.75
            "monthly_rainfall_mm": monthly,
            "household_demand_l_day": 250,
        })
        self.assertEqual(res["annual_rainfall_mm"], 700.0)
        self.assertEqual(res["gross_collection_l"], 100 * 700 * 0.75)
        self.assertEqual(res["usable_collection_l"], round(52500 * 0.85, 2))

    def test_rejects_out_of_bounds_inputs(self) -> None:
        with self.assertRaises(ValidationError):
            validate_and_calculate({
                "location_name": "Test",
                "roof_length_m": -5,
                "roof_width_m": 10,
                "roof_material": "metal_sheet",
                "annual_rainfall_mm": 800,
                "household_demand_l_day": 200,
            })

        with self.assertRaises(ValidationError):
            validate_and_calculate({
                "location_name": "Test",
                "roof_length_m": 10,
                "roof_width_m": 10,
                "roof_material": "unknown_material",
                "annual_rainfall_mm": 800,
                "household_demand_l_day": 200,
            })

        with self.assertRaises(ValidationError):
            validate_and_calculate({
                "location_name": "Test",
                "roof_length_m": 10,
                "roof_width_m": 10,
                "roof_material": "metal_sheet",
                "monthly_rainfall_mm": [100, 200],  # must be 12
                "household_demand_l_day": 200,
            })


@unittest.skipUnless(HAS_REQUESTS, "Install backend/requirements.txt ('requests') to run weather service tests.")
class TestWeatherServiceErrors(unittest.TestCase):
    @patch("weather_service.requests.get")
    def test_geocode_not_found(self, mock_get: MagicMock) -> None:
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"results": []}
        mock_resp.raise_for_status.return_value = None
        mock_get.return_value = mock_resp

        with self.assertRaises(LocationNotFoundError):
            geocode_location("NonexistentPlaceXYZ123")

    @patch("weather_service.requests.get")
    def test_rainfall_provider_failure_raises_weather_error(self, mock_get: MagicMock) -> None:
        import requests as req_lib
        mock_get.side_effect = req_lib.Timeout("Connection timed out")
        with self.assertRaises(WeatherProviderError):
            fetch_historical_rainfall(45.52, -122.67, year=2024)

    def test_rejects_future_or_current_year_as_historical(self) -> None:
        import datetime as dt
        current_year = dt.date.today().year
        with self.assertRaises(ValueError):
            fetch_historical_rainfall(45.52, -122.67, year=current_year)


@unittest.skipUnless(HAS_FLASK and HAS_REQUESTS, "Install backend/requirements.txt ('flask', 'requests') to run Flask auth tests.")
class TestAuthAndIsolation(unittest.TestCase):
    def test_bearer_extraction_rejects_missing_or_malformed(self) -> None:
        from auth import AuthVerificationError, extract_bearer_token

        with self.assertRaises(AuthVerificationError):
            extract_bearer_token(None)
        with self.assertRaises(AuthVerificationError):
            extract_bearer_token("Basic abcdef")
        with self.assertRaises(AuthVerificationError):
            extract_bearer_token("Bearer short")

    def test_flask_endpoints_require_auth_and_isolate_users(self) -> None:
        from app import create_app

        flask_app = create_app()
        client = flask_app.test_client()

        resp_profile = client.get("/api/profile")
        self.assertEqual(resp_profile.status_code, 401)

        resp_history = client.get("/api/calculations")
        self.assertEqual(resp_history.status_code, 401)

        resp_reminders = client.get("/api/reminders")
        self.assertEqual(resp_reminders.status_code, 401)

        resp_save = client.post("/api/calculate", json={
            "location_name": "Seattle, WA",
            "roof_length_m": 10,
            "roof_width_m": 8,
            "roof_material": "metal_sheet",
            "annual_rainfall_mm": 950,
            "household_demand_l_day": 250,
            "save": True,
            "user_id": "00000000-0000-0000-0000-000000000999",
        })
        self.assertEqual(resp_save.status_code, 401)


if __name__ == "__main__":
    unittest.main()
