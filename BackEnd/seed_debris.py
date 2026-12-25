"""Fetch and upsert 10 live debris objects from CelesTrak into MySQL."""

from datetime import datetime, timezone
import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

from config import Config
from database import Database
from tle_service import CelesTrakService

TARGET_COUNT = 10
DEBRIS_GROUPS = ["iridium-33-debris", "cosmos-2251-debris", "cosmos-1408-debris", "fengyun-1c-debris"]


def main():
    config = Config()
    db = Database(config)
    tle = CelesTrakService(config.CELESTRAK_BASE_URL)

    # Check how many DEBRIS objects are already in MySQL
    existing_row = db.execute(
        "SELECT COUNT(*) AS total FROM space_objects WHERE object_type='DEBRIS'",
        fetchone=True,
    ) or {}
    existing_count = existing_row.get("total", 0)
    print(f"Existing DEBRIS records in MySQL: {existing_count}")

    if existing_count >= TARGET_COUNT:
        print(f"Already have {existing_count} DEBRIS records (target: {TARGET_COUNT}).")
        return

    needed = TARGET_COUNT - existing_count
    selected = []
    seen_ids = set(
        row["norad_id"]
        for row in db.execute("SELECT norad_id FROM space_objects WHERE object_type='DEBRIS'", fetch=True)
    )

    for group in DEBRIS_GROUPS:
        if len(selected) >= needed:
            break
        try:
            records = tle.fetch_group(group)
        except Exception as exc:
            print(f"Skipping {group}: {exc}")
            continue
        for rec in records:
            if rec["norad_id"] in seen_ids:
                continue
            rec["object_type"] = "DEBRIS"
            selected.append(rec)
            seen_ids.add(rec["norad_id"])
            if len(selected) >= needed:
                break

    if not selected:
        raise RuntimeError("Could not fetch any debris TLE records from CelesTrak.")

    now_mysql = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    upsert_sql = (
        "INSERT INTO space_objects "
        "(name, norad_id, object_type, inclination, orbital_period, tle_line1, tle_line2, updated_at) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
        "ON DUPLICATE KEY UPDATE "
        "name=VALUES(name), object_type='DEBRIS', inclination=VALUES(inclination), "
        "orbital_period=VALUES(orbital_period), tle_line1=VALUES(tle_line1), "
        "tle_line2=VALUES(tle_line2), updated_at=VALUES(updated_at)"
    )
    rows = [
        (
            r["name"], r["norad_id"], "DEBRIS",
            r["inclination"], r["period"], r["line1"], r["line2"], now_mysql,
        )
        for r in selected
    ]
    db.executemany(upsert_sql, rows)

    final_row = db.execute(
        "SELECT COUNT(*) AS total FROM space_objects WHERE object_type='DEBRIS'",
        fetchone=True,
    ) or {}
    print(f"Added/updated {len(rows)} live debris records:")
    for r in selected:
        print(f"  - NORAD {r['norad_id']}: {r['name']}")
    print(f"Total DEBRIS records in MySQL now: {final_row.get('total', 0)}")


if __name__ == "__main__":
    main()
