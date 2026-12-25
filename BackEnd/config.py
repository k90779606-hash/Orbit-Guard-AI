import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent / "Front End"


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "orbitguard-development-key")
    PORT = int(os.getenv("PORT", "5000"))

    # MySQL configuration (SQLite fallback intentionally disabled)
    MYSQL_HOST = os.getenv("MYSQL_HOST", "localhost")
    MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
    MYSQL_USER = os.getenv("MYSQL_USER", "root")
    MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
    MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "orbitguard_db")

    CELESTRAK_BASE_URL = os.getenv(
        "CELESTRAK_BASE_URL",
        "https://celestrak.org/NORAD/elements/gp.php",
    )
