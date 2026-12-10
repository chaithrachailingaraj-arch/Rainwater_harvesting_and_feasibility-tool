"""
Supabase access-token verification middleware for Flask.
Derives user identity strictly from Supabase's verified /auth/v1/user response;
never trusts user IDs supplied in the request body or query parameters.
"""

from __future__ import annotations

import os
from functools import wraps
from typing import Any, Callable, Dict, Optional
import requests
from flask import g, jsonify, request


class AuthVerificationError(Exception):
    """Raised when an access token is missing, malformed, or invalid."""


def extract_bearer_token(auth_header: Optional[str]) -> str:
    if not auth_header:
        raise AuthVerificationError("Missing Authorization header.")
    parts = auth_header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise AuthVerificationError("Authorization header must use 'Bearer <token>' format.")
    token = parts[1].strip()
    if len(token) < 20 or len(token) > 4096:
        raise AuthVerificationError("Invalid access token format.")
    return token


def verify_supabase_token(token: str) -> Dict[str, Any]:
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    api_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")

    if not supabase_url or not api_key:
        raise RuntimeError("Supabase backend credentials are not configured on the server.")

    try:
        resp = requests.get(
            f"{supabase_url}/auth/v1/user",
            headers={
                "Authorization": f"Bearer {token}",
                "apikey": api_key,
            },
            timeout=8,
        )
    except requests.RequestException as exc:
        raise RuntimeError(f"Unable to verify session with authentication provider: {exc}") from exc

    if resp.status_code != 200:
        raise AuthVerificationError("Session token is invalid or expired.")

    user_data = resp.json()
    user_id = user_data.get("id")
    if not user_id:
        raise AuthVerificationError("Verified token did not contain a valid user subject.")

    return {
        "id": str(user_id),
        "email": user_data.get("email", ""),
        "user_metadata": user_data.get("user_metadata") or {},
    }


def require_auth(fn: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        try:
            token = extract_bearer_token(request.headers.get("Authorization"))
            user = verify_supabase_token(token)
        except AuthVerificationError as exc:
            return jsonify({"error": str(exc)}), 401
        except RuntimeError as exc:
            return jsonify({"error": str(exc)}), 503

        g.user = user
        g.access_token = token
        return fn(*args, **kwargs)

    return wrapper


def try_optional_auth() -> Optional[Dict[str, Any]]:
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        return None
    token = extract_bearer_token(auth_header)
    user = verify_supabase_token(token)
    g.user = user
    g.access_token = token
    return user
