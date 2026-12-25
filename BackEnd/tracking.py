from datetime import datetime, timezone

try:
    from sgp4.api import Satrec, jday
except ImportError:
    Satrec = None
    jday = None


def propagate_object(record, at_time=None):
    at_time = at_time or datetime.now(timezone.utc)
    if not record or not record.get("tle_line1") or not record.get("tle_line2") or Satrec is None:
        return None
    try:
        satellite = Satrec.twoline2rv(record["tle_line1"], record["tle_line2"])
        jd, fr = jday(
            at_time.year, at_time.month, at_time.day,
            at_time.hour, at_time.minute,
            at_time.second + at_time.microsecond / 1_000_000,
        )
        error, position, velocity = satellite.sgp4(jd, fr)
        if error:
            return None
        speed = sum(v * v for v in velocity) ** 0.5
        return {
            "position_km": [round(p, 3) for p in position],
            "velocity_km_s": [round(v, 6) for v in velocity],
            "speed_km_s": round(speed, 6),
            "timestamp": at_time.isoformat(),
            "frame": "TEME",
        }
    except Exception:
        return None
