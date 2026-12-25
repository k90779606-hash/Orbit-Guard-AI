import os
from dotenv import load_dotenv
from flask import Flask, send_from_directory, jsonify
from flask_cors import CORS

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
from config import Config, FRONTEND_DIR
from database import Database
from tle_service import CelesTrakService
from routes import api, create_routes


app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path="")
app.config.from_object(Config)
CORS(app)

config = Config()
db = Database(config)
tle_service = CelesTrakService(config.CELESTRAK_BASE_URL)
create_routes(db, tle_service, config)
app.register_blueprint(api)


def init_schema():
    statements = [
        """CREATE TABLE IF NOT EXISTS space_objects (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            norad_id VARCHAR(20) NOT NULL UNIQUE,
            object_type VARCHAR(40) NOT NULL,
            inclination DOUBLE,
            orbital_period DOUBLE,
            tle_line1 TEXT,
            tle_line2 TEXT,
            updated_at DATETIME
        )""",
        """CREATE TABLE IF NOT EXISTS tracking_history (
            id INT AUTO_INCREMENT PRIMARY KEY,
            norad_id VARCHAR(20) NOT NULL,
            active BOOLEAN DEFAULT TRUE,
            tracked_at DATETIME NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS collision_alerts (
            id INT AUTO_INCREMENT PRIMARY KEY,
            object_a VARCHAR(20),
            object_b VARCHAR(20),
            risk_class VARCHAR(20),
            separation_km DOUBLE,
            created_at DATETIME,
            acknowledged BOOLEAN DEFAULT FALSE
        )""",
        """CREATE TABLE IF NOT EXISTS collision_analyses (
            id INT AUTO_INCREMENT PRIMARY KEY,
            object_a VARCHAR(20),
            object_b VARCHAR(20),
            closest_approach_km DOUBLE,
            closest_approach_time VARCHAR(40),
            relative_velocity_km_s DOUBLE,
            risk_class VARCHAR(20),
            status VARCHAR(20),
            created_at VARCHAR(40)
        )""",
        """CREATE TABLE IF NOT EXISTS contact_messages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(120),
            email VARCHAR(255),
            message TEXT,
            created_at DATETIME
        )""",
        """CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            password_hash VARCHAR(255),
            created_at DATETIME NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS orbital_data (
            id INT AUTO_INCREMENT PRIMARY KEY,
            norad_id VARCHAR(20) NOT NULL,
            altitude_km DOUBLE,
            velocity_km_s DOUBLE,
            inclination DOUBLE,
            epoch DATETIME
        )""",
    ]
    for statement in statements:
        db.execute(statement)


init_schema()


@app.route("/")
@app.route("/<path:page>")
def frontend(page="index.html"):
    if page and "." not in page:
        page += ".html"
    candidate = (FRONTEND_DIR / page).resolve()
    if candidate.is_file() and str(candidate).startswith(str(FRONTEND_DIR.resolve())):
        return send_from_directory(str(FRONTEND_DIR), candidate.name)
    return send_from_directory(str(FRONTEND_DIR), "index.html")


@app.errorhandler(404)
def not_found(error):
    return jsonify({"error": "Resource not found"}), 404


if __name__ == "__main__":
    print(f"OrbitGuard AI starting on http://localhost:{config.PORT} (MySQL: {config.MYSQL_HOST}:{config.MYSQL_PORT}/{config.MYSQL_DATABASE})")
    app.run(host="0.0.0.0", port=config.PORT, debug=True)
