import os
from decimal import Decimal


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "change-me-in-production")
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL", "sqlite:///library.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "0") == "1"
    LIBRARY_NAME = "Riverside Community Library"
    # Library rules (editable from settings in the app)
    DEFAULT_LOAN_DAYS = 14
    MAX_ACTIVE_LOANS = 5
    DAILY_FINE_RATE = Decimal("0.50")
    MAX_FINE_CAP = None  # Decimal value or None for no cap
    LOGIN_MAX_ATTEMPTS = 5
    LOGIN_WINDOW_MINUTES = 15