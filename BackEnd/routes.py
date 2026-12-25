from datetime import datetime, timezone
from flask import Blueprint, jsonify, request


api = Blueprint("api", __name__, url_prefix="/api")


def utc_mysql_now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def create_routes(db, tle_service, config):
    @api.route("/health")
    def health():
        connected = db.is_connected()
        return jsonify({
            "status": "ok" if connected else "degraded",
            "backend": "online",
            "api_port": config.PORT,
            "database": "mysql",
            "database_connected": connected,
            "database_host": config.MYSQL_HOST,
            "database_port": config.MYSQL_PORT,
            "database_name": config.MYSQL_DATABASE,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }), (200 if connected else 503)

    @api.route("/dashboard")
    def dashboard():
        counts = db.execute(
            "SELECT COUNT(*) AS total FROM space_objects",
            fetchone=True,
        ) or {}
        satellites = db.execute(
            "SELECT COUNT(*) AS total FROM space_objects WHERE object_type='SATELLITE'",
            fetchone=True,
        ) or {}
        debris = db.execute(
            "SELECT COUNT(*) AS total FROM space_objects WHERE object_type='DEBRIS'",
            fetchone=True,
        ) or {}
        tracked = db.execute(
            "SELECT COUNT(*) AS total FROM tracking_history WHERE active=1",
            fetchone=True,
        ) or {}
        approaches = db.execute(
            "SELECT COUNT(*) AS total FROM collision_analyses WHERE status='COMPLETE'",
            fetchone=True,
        ) or {}
        high = db.execute(
            "SELECT COUNT(*) AS total FROM collision_alerts WHERE risk_class='HIGH RISK'",
            fetchone=True,
        ) or {}
        update = db.execute(
            "SELECT MAX(updated_at) AS value FROM space_objects",
            fetchone=True,
        ) or {}
        last_update = update.get("value")
        if hasattr(last_update, "isoformat"):
            last_update = last_update.isoformat()
        return jsonify({
            "total_tracked_objects": counts.get("total", 0),
            "active_satellites": satellites.get("total", 0),
            "space_debris_objects": debris.get("total", 0),
            "currently_monitored_objects": tracked.get("total", 0),
            "potential_close_approaches": approaches.get("total", 0),
            "high_risk_alerts": high.get("total", 0),
            "last_successful_data_update": last_update,
            "data_status": "LIVE" if counts.get("total", 0) > 0 else "NO_DATA",
        })

    @api.route("/space-objects")
    def space_objects():
        limit = min(max(int(request.args.get("limit", 100)), 1), 500)
        search = request.args.get("search", "").strip()
        obj_type = request.args.get("type", "").strip().upper()
        clauses = []
        params = []
        if obj_type in ("SATELLITE", "DEBRIS"):
            clauses.append("object_type=%s")
            params.append(obj_type)
        if search:
            like = "%" + search + "%"
            clauses.append("(name LIKE %s OR norad_id LIKE %s)")
            params.extend([like, like])
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.append(limit)
        rows = db.execute(
            f"SELECT * FROM space_objects {where_sql} ORDER BY name LIMIT %s",
            tuple(params),
            fetch=True,
        )
        for row in rows:
            if hasattr(row.get("updated_at"), "isoformat"):
                row["updated_at"] = row["updated_at"].isoformat()
        return jsonify({"data": rows, "count": len(rows)})

    @api.route("/space-objects/<norad_id>")
    def space_object(norad_id):
        row = db.execute(
            "SELECT * FROM space_objects WHERE norad_id=%s",
            (norad_id,),
            fetchone=True,
        )
        if not row:
            return jsonify({"error": "Space object not found"}), 404
        if hasattr(row.get("updated_at"), "isoformat"):
            row["updated_at"] = row["updated_at"].isoformat()
        return jsonify(row)

    @api.route("/track", methods=["POST"])
    def track():
        payload = request.get_json(silent=True) or {}
        norad_id = str(payload.get("norad_id", "")).strip()
        if not norad_id:
            return jsonify({"error": "norad_id is required"}), 400
        row = db.execute(
            "SELECT * FROM space_objects WHERE norad_id=%s",
            (norad_id,),
            fetchone=True,
        )
        if not row:
            return jsonify({"error": "Space object not found"}), 404
        tracking_id = db.execute(
            "INSERT INTO tracking_history (norad_id, active, tracked_at) VALUES (%s, 1, %s)",
            (norad_id, utc_mysql_now()),
        )
        if hasattr(row.get("updated_at"), "isoformat"):
            row["updated_at"] = row["updated_at"].isoformat()
        return jsonify({"id": tracking_id, "object": row, "active": True})

    @api.route("/track/<int:tracking_id>", methods=["DELETE"])
    def stop_track(tracking_id):
        db.execute(
            "UPDATE tracking_history SET active=0 WHERE id=%s",
            (tracking_id,),
        )
        return jsonify({"success": True})

    @api.route("/orbit/<norad_id>")
    def orbit(norad_id):
        row = db.execute(
            "SELECT * FROM space_objects WHERE norad_id=%s",
            (norad_id,),
            fetchone=True,
        )
        if not row:
            return jsonify({"error": "Space object not found"}), 404
        if hasattr(row.get("updated_at"), "isoformat"):
            row["updated_at"] = row["updated_at"].isoformat()
        from tracking import propagate_object
        position = propagate_object(row)
        if not position:
            return jsonify({
                "data": row,
                "propagation": None,
                "mode": "SIMULATION",
                "message": "No valid TLE available for SGP4 propagation.",
            })
        return jsonify({"data": row, "propagation": position, "mode": "LIVE_TLE"})

    @api.route("/collision-analysis", methods=["POST", "GET", "DELETE"])
    def collision_analysis():
        if request.method == "DELETE":
            db.execute("DELETE FROM collision_analyses")
            return jsonify({"success": True, "message": "Collision analysis history cleared."})
        if request.method == "GET":
            rows = db.execute(
                "SELECT * FROM collision_analyses ORDER BY created_at DESC LIMIT 100",
                fetch=True,
            )
            return jsonify({"data": rows})
        payload = request.get_json(silent=True) or {}
        norad_a = str(payload.get("object_a", payload.get("norad_a", ""))).strip()
        norad_b = str(payload.get("object_b", payload.get("norad_b", ""))).strip()
        if not norad_a or not norad_b:
            return jsonify({"error": "object_a and object_b are required"}), 400
        object_a = db.execute("SELECT * FROM space_objects WHERE norad_id=%s", (norad_a,), fetchone=True)
        object_b = db.execute("SELECT * FROM space_objects WHERE norad_id=%s", (norad_b,), fetchone=True)
        if not object_a or not object_b:
            return jsonify({"error": "One or both space objects were not found"}), 404
        from collision_prediction import analyze_objects
        result = analyze_objects(object_a, object_b)
        # Live refreshes can request a fresh estimate without creating history or alerts.
        if payload.get("preview") is True:
            return jsonify({"object_a": {"name": object_a["name"]},
                            "object_b": {"name": object_b["name"]}, **result})
        now_mysql = utc_mysql_now()
        record = {
            "object_a": norad_a,
            "object_b": norad_b,
            "closest_approach_km": result.get("closest_approach_km"),
            "closest_approach_time": result.get("closest_approach_time"),
            "relative_velocity_km_s": result.get("relative_velocity_km_s"),
            "risk_class": result.get("risk_classification"),
            "status": result["status"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        db.execute(
            "INSERT INTO collision_analyses "
            "(object_a,object_b,closest_approach_km,closest_approach_time,"
            "relative_velocity_km_s,risk_class,status,created_at) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
            (
                record["object_a"], record["object_b"], record["closest_approach_km"],
                record["closest_approach_time"], record["relative_velocity_km_s"],
                record["risk_class"], record["status"], record["created_at"],
            ),
        )
        if result.get("risk_classification") in ("LOW RISK", "MEDIUM RISK", "HIGH RISK"):
            db.execute(
                "INSERT INTO collision_alerts "
                "(object_a,object_b,risk_class,separation_km,created_at,acknowledged) "
                "VALUES (%s,%s,%s,%s,%s,0)",
                (
                    norad_a, norad_b, result["risk_classification"],
                    result.get("closest_approach_km"), now_mysql,
                ),
            )
        if hasattr(object_a.get("updated_at"), "isoformat"):
            object_a["updated_at"] = object_a["updated_at"].isoformat()
        if hasattr(object_b.get("updated_at"), "isoformat"):
            object_b["updated_at"] = object_b["updated_at"].isoformat()
        return jsonify({"object_a": object_a, "object_b": object_b, **result})

    @api.route("/alerts", methods=["GET", "DELETE"])
    def alerts():
        if request.method == "DELETE":
            db.execute("DELETE FROM collision_alerts")
            return jsonify({"success": True, "message": "Collision alerts history cleared."})
        risk = request.args.get("risk")
        if risk:
            rows = db.execute(
                "SELECT * FROM collision_alerts WHERE risk_class=%s ORDER BY created_at DESC",
                (risk.upper() + " RISK",),
                fetch=True,
            )
        else:
            rows = db.execute(
                "SELECT * FROM collision_alerts ORDER BY created_at DESC",
                fetch=True,
            )
        for row in rows:
            if hasattr(row.get("created_at"), "isoformat"):
                row["created_at"] = row["created_at"].isoformat()
        return jsonify({"data": rows})

    @api.route("/analytics")
    def analytics():
        counts = db.execute(
            "SELECT object_type, COUNT(*) AS count FROM space_objects GROUP BY object_type",
            fetch=True,
        )
        risk = db.execute(
            "SELECT risk_class, COUNT(*) AS count FROM collision_alerts GROUP BY risk_class",
            fetch=True,
        )
        tracking = db.execute(
            "SELECT COUNT(*) AS count FROM tracking_history",
            fetchone=True,
        ) or {"count": 0}
        return jsonify({
            "object_distribution": counts,
            "risk_distribution": risk,
            "tracking_activity": tracking["count"],
        })

    @api.route("/refresh-data", methods=["POST"])
    def refresh_data():
        payload = request.get_json(silent=True) or {}
        group = payload.get("group", "active")
        try:
            records = tle_service.fetch_group(group)
        except Exception as exc:
            return jsonify({
                "status": "FAILED",
                "mode": "NO_DATA",
                "error": f"CelesTrak refresh failed for group '{group}': {exc}",
            }), 503

        now_mysql = utc_mysql_now()
        batch_values = [
            (
                record["name"],
                record["norad_id"],
                record.get("object_type", "SATELLITE"),
                record["inclination"],
                record["period"],
                record["line1"],
                record["line2"],
                now_mysql,
            )
            for record in records
        ]
        upsert_sql = (
            "INSERT INTO space_objects "
            "(name, norad_id, object_type, inclination, orbital_period, "
            "tle_line1, tle_line2, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
            "ON DUPLICATE KEY UPDATE "
            "name=VALUES(name), object_type=VALUES(object_type), "
            "inclination=VALUES(inclination), orbital_period=VALUES(orbital_period), "
            "tle_line1=VALUES(tle_line1), tle_line2=VALUES(tle_line2), "
            "updated_at=VALUES(updated_at)"
        )
        chunk_size = 500
        for i in range(0, len(batch_values), chunk_size):
            db.executemany(upsert_sql, batch_values[i:i + chunk_size])

        total_row = db.execute("SELECT COUNT(*) AS total FROM space_objects", fetchone=True) or {}
        return jsonify({
            "status": "SUCCESS",
            "mode": "LIVE_TLE",
            "group": group,
            "fetched": len(records),
            "inserted": len(records),
            "total_in_db": total_row.get("total", len(records)),
            "database": "mysql",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })

    @api.route("/contact", methods=["POST"])
    def contact():
        payload = request.get_json(silent=True) or {}
        name = str(payload.get("name", "")).strip()
        email = str(payload.get("email", "")).strip()
        message = str(payload.get("message", "")).strip()
        if not name or not email or not message:
            return jsonify({"error": "name, email and message are required"}), 400
        db.execute(
            "INSERT INTO contact_messages (name,email,message,created_at) VALUES (%s,%s,%s,%s)",
            (name, email, message, utc_mysql_now()),
        )
        return jsonify({"success": True, "message": "Message submitted successfully."})
