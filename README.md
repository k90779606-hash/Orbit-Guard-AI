# OrbitGuard AI

Full-stack space-object monitoring dashboard built with Flask, MySQL, CelesTrak TLE data, SGP4, Three.js, and Chart.js.

## Run

```powershell
cd "C:\Users\Raghul K\OneDrive\Desktop\OrbitGuard AI"
py -m pip install -r BackEnd\requirements.txt
py BackEnd\app.py
```

Open `http://localhost:5000`.

### MySQL Configuration

Copy `BackEnd\.env.example` to `BackEnd\.env` and set your MySQL credentials (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`). SQLite fallback is disabled — the backend connects exclusively to MySQL and creates `orbitguard_db` tables automatically on startup.

Refresh live CelesTrak GP data (`https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle`) from the Dashboard.

