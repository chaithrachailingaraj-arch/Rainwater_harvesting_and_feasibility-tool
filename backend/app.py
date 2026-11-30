"""
Rainwise Flask API Application.
Handles geocoding, historical rainfall lookup, rainwater harvesting calculations,
and authenticated owner-scoped profile, history, and reminder operations.
"""

from __future__ import annotations

import datetime as dt
import os
import re
from typing import Any, Dict
from dotenv import load_dotenv
from flask import Flask, g, jsonify, request
from flask_cors import CORS

from auth import AuthVerificationError, require_auth, try_optional_auth
from calculations import ValidationError, validate_and_calculate
from supabase_client import (
    SupabaseQueryError,
    delete_calculation_by_id,
    delete_reminder,
    get_calculation_by_id,
    get_profile,
    insert_calculation,
    insert_reminder,
    list_calculations,
    list_reminders,
    update_reminder,
    upsert_profile,
)
from weather_service import LocationNotFoundError, WeatherProviderError, fetch_historical_rainfall, geocode_location

load_dotenv()

UUID_PATTERN = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
VALID_COMPONENTS = {"gutter", "first_flush", "filter", "tank", "pump"}


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 256 * 1024  # 256 KB max request payload

    raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip() and o.strip() != "*"]
    if not allowed_origins:
        allowed_origins = ["http://localhost:3000"]

    CORS(
        app,
        resources={r"/api/*": {"origins": allowed_origins}},
        supports_credentials=False,
        allow_headers=["Authorization", "Content-Type"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    @app.get("/api/health")
    def health() -> Any:
        return jsonify({
            "status": "ok",
            "service": "rainwise-flask-api",
            "supabase_configured": bool(os.getenv("SUPABASE_URL") and (os.getenv("SUPABASE_ANON_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY"))),
        })

    @app.get("/api/geocode")
    def api_geocode() -> Any:
        query = request.args.get("q", "").strip()
        if not query:
            return jsonify({"error": "Query parameter 'q' is required."}), 400
        try:
            places = geocode_location(query, count=5)
            return jsonify({"results": places})
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except LocationNotFoundError as exc:
            return jsonify({"error": str(exc)}), 404
        except WeatherProviderError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.get("/api/rainfall")
    def api_rainfall() -> Any:
        try:
            lat = float(request.args.get("lat", ""))
            lon = float(request.args.get("lon", ""))
        except (TypeError, ValueError):
            return jsonify({"error": "Valid numeric 'lat' and 'lon' query parameters are required."}), 400

        period = request.args.get("period", "").strip()
        raw_year = request.args.get("year")
        raw_start = request.args.get("start_year")
        raw_end = request.args.get("end_year")

        year = None
        start_year = None
        end_year = None
        try:
            if period == "1990-2025":
                start_year = int(raw_start) if raw_start else 1990
                end_year = int(raw_end) if raw_end else 2025
            elif raw_start or raw_end:
                start_year = int(raw_start) if raw_start else 1990
                end_year = int(raw_end) if raw_end else 2025
            elif raw_year:
                year = int(raw_year)
        except ValueError:
            return jsonify({"error": "Year parameters must be integers."}), 400

        try:
            rainfall = fetch_historical_rainfall(lat, lon, year=year, start_year=start_year, end_year=end_year)
            return jsonify(rainfall)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except WeatherProviderError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.post("/api/calculate")
    def api_calculate() -> Any:
        payload: Dict[str, Any] = request.get_json(silent=True) or {}
        save_requested = bool(payload.get("save", False))

        try:
            result = validate_and_calculate(payload)
        except ValidationError as exc:
            return jsonify({"error": str(exc)}), 400

        if not save_requested:
            return jsonify({"calculation": result, "saved": False})

        try:
            user = try_optional_auth()
        except AuthVerificationError as exc:
            return jsonify({"error": str(exc)}), 401
        except RuntimeError as exc:
            return jsonify({"error": str(exc)}), 503

        if not user:
            return jsonify({"error": "Authentication is required to save calculations."}), 401

        db_row = {
            "location_name": result["location_name"],
            "latitude": result["latitude"],
            "longitude": result["longitude"],
            "rainfall_source": result["rainfall_source"],
            "rainfall_period": result["rainfall_period"],
            "rainfall_unit": result["rainfall_unit"],
            "is_manual_rainfall": result["is_manual_rainfall"],
            "roof_length_m": result["roof_length_m"],
            "roof_width_m": result["roof_width_m"],
            "roof_area_m2": result["roof_area_m2"],
            "roof_material": result["roof_material"],
            "runoff_coefficient": result["runoff_coefficient"],
            "system_loss_rate": result["system_loss_rate"],
            "annual_rainfall_mm": result["annual_rainfall_mm"],
            "monthly_rainfall_mm": result["monthly_rainfall_mm"],
            "household_demand_l_day": result["household_demand_l_day"],
            "gross_collection_l": result["gross_collection_l"],
            "usable_collection_l": result["usable_collection_l"],
            "avg_daily_collection_l": result["avg_daily_collection_l"],
            "recommended_tank_l": result["recommended_tank_l"],
            "harvesting_method": result["harvesting_method"],
            "indicative_cost": result["indicative_cost"],
            "estimated_annual_savings": result["estimated_annual_savings"],
            "assumptions": result["assumptions"],
        }
        try:
            saved_row = insert_calculation(user["id"], db_row, g.access_token)
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

        return jsonify({"calculation": result, "saved": True, "record": saved_row}), 201

    @app.get("/api/profile")
    @require_auth
    def api_get_profile() -> Any:
        try:
            profile = get_profile(g.user["id"], g.access_token)
            if not profile:
                fallback_name = (
                    g.user.get("user_metadata", {}).get("full_name")
                    or g.user.get("email", "").split("@")[0]
                    or "Rainwise User"
                )
                profile = {
                    "id": g.user["id"],
                    "full_name": fallback_name,
                    "email": g.user.get("email", ""),
                    "location_name": "",
                    "household_size": 3,
                    "water_tariff_per_kl": 2.50,
                }
            return jsonify({"profile": profile})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.put("/api/profile")
    @require_auth
    def api_update_profile() -> Any:
        payload = request.get_json(silent=True) or {}
        full_name = str(payload.get("full_name", "")).strip()
        if not full_name or len(full_name) > 120:
            return jsonify({"error": "Full name must be 1–120 characters."}), 400

        location_name = str(payload.get("location_name", "")).strip()[:180]
        try:
            household_size = int(payload.get("household_size", 3))
            water_tariff = float(payload.get("water_tariff_per_kl", 2.50))
        except (TypeError, ValueError):
            return jsonify({"error": "Household size and water tariff must be valid numbers."}), 400

        if not (1 <= household_size <= 30):
            return jsonify({"error": "Household size must be between 1 and 30."}), 400
        if not (0.0 <= water_tariff <= 100.0):
            return jsonify({"error": "Water tariff must be between 0 and 100."}), 400

        try:
            updated = upsert_profile(
                g.user["id"],
                g.user.get("email", ""),
                {
                    "full_name": full_name,
                    "location_name": location_name,
                    "household_size": household_size,
                    "water_tariff_per_kl": round(water_tariff, 2),
                },
                g.access_token,
            )
            return jsonify({"profile": updated})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.get("/api/calculations")
    @require_auth
    def api_list_calculations() -> Any:
        try:
            rows = list_calculations(g.user["id"], g.access_token)
            return jsonify({"calculations": rows})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.get("/api/calculations/<calc_id>")
    @require_auth
    def api_get_calculation(calc_id: str) -> Any:
        if not UUID_PATTERN.match(calc_id):
            return jsonify({"error": "Invalid calculation ID."}), 400
        try:
            row = get_calculation_by_id(g.user["id"], calc_id, g.access_token)
            if not row:
                return jsonify({"error": "Calculation record not found."}), 404
            return jsonify({"record": row})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.delete("/api/calculations/<calc_id>")
    @require_auth
    def api_delete_calculation(calc_id: str) -> Any:
        if not UUID_PATTERN.match(calc_id):
            return jsonify({"error": "Invalid calculation ID."}), 400
        try:
            deleted = delete_calculation_by_id(g.user["id"], calc_id, g.access_token)
            if not deleted:
                return jsonify({"error": "Calculation record not found."}), 404
            return jsonify({"deleted": True, "id": calc_id})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.get("/api/reminders")
    @require_auth
    def api_list_reminders() -> Any:
        try:
            rows = list_reminders(g.user["id"], g.access_token)
            return jsonify({"reminders": rows})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.post("/api/reminders")
    @require_auth
    def api_create_reminder() -> Any:
        payload = request.get_json(silent=True) or {}
        title = str(payload.get("title", "")).strip()
        if not title or len(title) > 160:
            return jsonify({"error": "Reminder title must be 1–160 characters."}), 400

        component_type = str(payload.get("component_type", "filter")).strip().lower()
        if component_type not in VALID_COMPONENTS:
            return jsonify({"error": "Invalid component_type."}), 400

        try:
            interval_days = int(payload.get("interval_days", 90))
        except (TypeError, ValueError):
            return jsonify({"error": "interval_days must be an integer."}), 400
        if not (1 <= interval_days <= 1825):
            return jsonify({"error": "interval_days must be between 1 and 1825."}), 400

        next_due_date = str(payload.get("next_due_date", "")).strip()
        try:
            dt.date.fromisoformat(next_due_date)
        except ValueError:
            return jsonify({"error": "next_due_date must be a valid YYYY-MM-DD date."}), 400

        notes = str(payload.get("notes", "")).strip()[:500]
        try:
            created = insert_reminder(
                g.user["id"],
                {
                    "title": title,
                    "component_type": component_type,
                    "interval_days": interval_days,
                    "next_due_date": next_due_date,
                    "notes": notes,
                    "is_completed": False,
                },
                g.access_token,
            )
            return jsonify({"reminder": created}), 201
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.patch("/api/reminders/<rem_id>")
    @require_auth
    def api_update_reminder(rem_id: str) -> Any:
        if not UUID_PATTERN.match(rem_id):
            return jsonify({"error": "Invalid reminder ID."}), 400
        payload = request.get_json(silent=True) or {}
        patch: Dict[str, Any] = {}

        if "is_completed" in payload:
            completed = bool(payload["is_completed"])
            patch["is_completed"] = completed
            patch["completed_at"] = dt.datetime.now(dt.timezone.utc).isoformat() if completed else None
        if "next_due_date" in payload:
            try:
                dt.date.fromisoformat(str(payload["next_due_date"]))
                patch["next_due_date"] = str(payload["next_due_date"])
            except ValueError:
                return jsonify({"error": "next_due_date must be YYYY-MM-DD."}), 400
        if "title" in payload:
            title = str(payload["title"]).strip()
            if not title or len(title) > 160:
                return jsonify({"error": "Title must be 1–160 characters."}), 400
            patch["title"] = title

        if not patch:
            return jsonify({"error": "No valid fields provided for update."}), 400

        try:
            updated = update_reminder(g.user["id"], rem_id, patch, g.access_token)
            if not updated:
                return jsonify({"error": "Reminder not found."}), 404
            return jsonify({"reminder": updated})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    @app.delete("/api/reminders/<rem_id>")
    @require_auth
    def api_delete_reminder(rem_id: str) -> Any:
        if not UUID_PATTERN.match(rem_id):
            return jsonify({"error": "Invalid reminder ID."}), 400
        try:
            deleted = delete_reminder(g.user["id"], rem_id, g.access_token)
            if not deleted:
                return jsonify({"error": "Reminder not found."}), 404
            return jsonify({"deleted": True, "id": rem_id})
        except SupabaseQueryError as exc:
            return jsonify({"error": str(exc)}), 502

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_ENV") == "development")
