# Rainwise — Rainwater Harvesting Feasibility & Awareness Tool

Rainwise combines an interactive Three.js (React Three Fiber + Drei) catchment visualization, historical rainfall lookup via Open-Meteo ERA5 archives, a deterministic engineering feasibility calculator, Recharts visualizations, print-ready PDF reporting, Supabase Authentication & Row-Level Security (RLS), and a Python Flask API backend.

## Project Structure

- `src/` — React frontend, Three.js architectural catchment scene (`src/components/three/RainwiseScene.tsx`), Recharts dashboards, authentication flows, profile & reminder management.
- `backend/` — Python Flask API (`app.py`, `calculations.py`, `weather_service.py`, `auth.py`, `supabase_client.py`) and `unittest` test suite (`backend/tests/test_rainwise.py`).
- `supabase/schema.sql` — PostgreSQL tables (`profiles`, `calculations`, `maintenance_reminders`), indexes, foreign keys, `handle_new_user()` trigger, and owner-only RLS policies.
- `server.ts` — Express + Vite server on port `3000` (provides preview proxy / Open-Meteo endpoints and optionally forwards `/api/*` to `FLASK_API_URL`).

---

## 1. Supabase Setup

1. Create a project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** and run the full script in `supabase/schema.sql`. This creates `profiles`, `calculations`, and `maintenance_reminders`, enables RLS on all three tables, and attaches owner-only policies (`auth.uid() = id` / `auth.uid() = user_id`).
3. Under **Authentication -> URL Configuration**, add your frontend URLs (e.g., `http://localhost:3000/reset-password`) to **Redirect URLs** for password recovery.
4. Copy your Project URL and Anon Key into `.env` (for Vite frontend) and `backend/.env` (for Flask). Keep `SUPABASE_SERVICE_ROLE_KEY` strictly in `backend/.env` and **never** expose it in `VITE_*` variables.

---

## 2. Historical Rainfall & Geocoding Provider

Rainwise uses the **Open-Meteo Geocoding API** and **Open-Meteo Historical Weather Archive API (ERA5 Reanalysis)**:
- No API key is required for Open-Meteo historical archives.
- Only completed historical calendar years (e.g., `2025-01-01` to `2025-12-31`) are queried and labeled with their exact source, period, and units (`mm`).
- Forecasts are never labeled as historical totals, and users can switch to manual monthly rainfall editing whenever lookup is unavailable.

---

## 3. Running Locally

### A. Python Flask Backend (Port 5000)

```bash
cd backend
cp .env.example .env
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and ALLOWED_ORIGINS
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

### B. React Frontend & Preview Server (Port 3000)

```bash
cp .env.example .env
# Fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
# Optionally set FLASK_API_URL=http://127.0.0.1:5000 (or VITE_API_BASE_URL=http://localhost:5000)
npm install
npm run dev
```

---

## 4. Verification & Test Suite

### Automated Unit & Security Tests

Run the Python backend test suite (calculations, input validation, weather error handling, token validation, and history isolation):

```bash
python3 -m unittest discover -s backend/tests -v
```

Run the TypeScript calculation tests & production build check:

```bash
node --experimental-strip-types --test tests/rainwiseMath.test.ts
npm run lint
npm run build
```

### Integration Checks Requiring Live Credentials

Before deploying to production, verify the following end-to-end with live Supabase credentials (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and running Flask (`pip install -r backend/requirements.txt`):
1. **Auth Flows**: Register a new user, confirm `profiles` row creation, sign out, sign back in, and test password reset redirect.
2. **History Isolation**: Create a calculation as User A, attempt `GET /api/calculations/<id>` and `DELETE /api/calculations/<id>` using User B's Bearer token, and verify `404` / RLS denial.
3. **Live Weather Lookup**: Query `/api/geocode?q=Portland` and `/api/rainfall?lat=45.5234&lon=-122.6762` with internet connectivity to confirm ERA5 daily aggregation matches `mm` units.
