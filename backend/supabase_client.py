"""
Owner-scoped Supabase PostgREST client used by Flask routes.
All queries explicitly scope by the verified user_id and forward the user's
access token (or service role where appropriate) so Postgres RLS + API scoping
both enforce owner isolation.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional
import requests


class SupabaseQueryError(Exception):
    """Raised when a Supabase PostgREST operation fails."""


def _headers(access_token: Optional[str] = None, prefer: Optional[str] = None) -> Dict[str, str]:
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    anon_key = os.getenv("SUPABASE_ANON_KEY", "")

    if not supabase_url or not (service_key or anon_key):
        raise SupabaseQueryError("Supabase environment variables are not configured.")

    api_key = anon_key or service_key
    bearer = access_token or service_key

    headers = {
        "apikey": api_key,
        "Authorization": f"Bearer {bearer}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def _rest_url(table: str) -> str:
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    return f"{supabase_url}/rest/v1/{table}"


def get_profile(user_id: str, access_token: str) -> Optional[Dict[str, Any]]:
    resp = requests.get(
        _rest_url("profiles"),
        headers=_headers(access_token),
        params={"id": f"eq.{user_id}", "select": "*"},
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to fetch profile.")
    rows = resp.json()
    return rows[0] if rows else None


def upsert_profile(user_id: str, email: str, data: Dict[str, Any], access_token: str) -> Dict[str, Any]:
    payload = {
        "id": user_id,
        "email": email,
        "full_name": data["full_name"],
        "location_name": data.get("location_name", ""),
        "household_size": data.get("household_size", 3),
        "water_tariff_per_kl": data.get("water_tariff_per_kl", 2.50),
    }
    resp = requests.post(
        _rest_url("profiles"),
        headers=_headers(access_token, prefer="resolution=merge-duplicates,return=representation"),
        params={"on_conflict": "id"},
        json=payload,
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError(f"Failed to update profile: {resp.text}")
    rows = resp.json()
    return rows[0] if rows else payload


def insert_calculation(user_id: str, calc_row: Dict[str, Any], access_token: str) -> Dict[str, Any]:
    payload = {**calc_row, "user_id": user_id}
    resp = requests.post(
        _rest_url("calculations"),
        headers=_headers(access_token, prefer="return=representation"),
        json=payload,
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError(f"Failed to save calculation: {resp.text}")
    rows = resp.json()
    return rows[0]


def list_calculations(user_id: str, access_token: str, limit: int = 50) -> List[Dict[str, Any]]:
    resp = requests.get(
        _rest_url("calculations"),
        headers=_headers(access_token),
        params={
            "user_id": f"eq.{user_id}",
            "order": "created_at.desc",
            "limit": str(min(max(limit, 1), 100)),
            "select": "*",
        },
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to load calculation history.")
    return resp.json()


def get_calculation_by_id(user_id: str, calc_id: str, access_token: str) -> Optional[Dict[str, Any]]:
    resp = requests.get(
        _rest_url("calculations"),
        headers=_headers(access_token),
        params={
            "id": f"eq.{calc_id}",
            "user_id": f"eq.{user_id}",
            "select": "*",
        },
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to load calculation.")
    rows = resp.json()
    return rows[0] if rows else None


def delete_calculation_by_id(user_id: str, calc_id: str, access_token: str) -> bool:
    resp = requests.delete(
        _rest_url("calculations"),
        headers=_headers(access_token, prefer="return=representation"),
        params={
            "id": f"eq.{calc_id}",
            "user_id": f"eq.{user_id}",
        },
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to delete calculation.")
    deleted = resp.json()
    return len(deleted) > 0


def list_reminders(user_id: str, access_token: str) -> List[Dict[str, Any]]:
    resp = requests.get(
        _rest_url("maintenance_reminders"),
        headers=_headers(access_token),
        params={
            "user_id": f"eq.{user_id}",
            "order": "is_completed.asc,next_due_date.asc",
            "select": "*",
        },
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to load maintenance reminders.")
    return resp.json()


def insert_reminder(user_id: str, data: Dict[str, Any], access_token: str) -> Dict[str, Any]:
    payload = {**data, "user_id": user_id}
    resp = requests.post(
        _rest_url("maintenance_reminders"),
        headers=_headers(access_token, prefer="return=representation"),
        json=payload,
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError(f"Failed to create reminder: {resp.text}")
    return resp.json()[0]


def update_reminder(user_id: str, rem_id: str, patch: Dict[str, Any], access_token: str) -> Optional[Dict[str, Any]]:
    resp = requests.patch(
        _rest_url("maintenance_reminders"),
        headers=_headers(access_token, prefer="return=representation"),
        params={
            "id": f"eq.{rem_id}",
            "user_id": f"eq.{user_id}",
        },
        json=patch,
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to update reminder.")
    rows = resp.json()
    return rows[0] if rows else None


def delete_reminder(user_id: str, rem_id: str, access_token: str) -> bool:
    resp = requests.delete(
        _rest_url("maintenance_reminders"),
        headers=_headers(access_token, prefer="return=representation"),
        params={
            "id": f"eq.{rem_id}",
            "user_id": f"eq.{user_id}",
        },
        timeout=8,
    )
    if resp.status_code >= 400:
        raise SupabaseQueryError("Failed to delete reminder.")
    return len(resp.json()) > 0
