from datetime import datetime, timedelta, timezone
from tracking import propagate_object


def classify_risk(distance_km):
    if distance_km < 500.0:
        return "HIGH RISK"
    if distance_km <= 2000.0:
        return "MEDIUM RISK"
    return "LOW RISK"


def analyze_objects(object_a, object_b, hours=24, step_seconds=300):
    now = datetime.now(timezone.utc)
    closest = None
    closest_time = now
    closest_relative_velocity = 0.0
    for elapsed in range(0, int(hours * 3600) + 1, step_seconds):
        current = now + timedelta(seconds=elapsed)
        pos_a = propagate_object(object_a, current)
        pos_b = propagate_object(object_b, current)
        if not pos_a or not pos_b:
            return {
                "status": "SIMULATED",
                "real_orbital_analysis": False,
                "message": "SGP4 analysis unavailable: both objects need valid TLE data.",
            }
        pa = pos_a["position_km"]
        pb = pos_b["position_km"]
        va = pos_a["velocity_km_s"]
        vb = pos_b["velocity_km_s"]
        distance = sum((pa[i] - pb[i]) ** 2 for i in range(3)) ** 0.5
        relative_speed = sum((va[i] - vb[i]) ** 2 for i in range(3)) ** 0.5
        if closest is None or distance < closest:
            closest = distance
            closest_time = current
            closest_relative_velocity = relative_speed
    return {
        "status": "COMPLETE",
        "real_orbital_analysis": True,
        "closest_approach_km": round(closest, 2),
        "closest_approach_time": closest_time.isoformat(),
        "relative_velocity_km_s": round(closest_relative_velocity, 2),
        "risk_classification": classify_risk(closest),
        "coordinate_frame": "TEME",
        "confirmation": "Estimated proximity only; not a confirmed collision probability.",
    }
