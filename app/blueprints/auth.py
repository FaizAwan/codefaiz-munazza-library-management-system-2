from datetime import datetime, timedelta
from flask import Blueprint, render_template, request, redirect, url_for, session, flash, current_app, g
from ..extensions import db
from ..models import User, LoginAttempt

bp = Blueprint("auth", __name__)


def too_many_attempts(identifier):
    window = datetime.utcnow() - timedelta(minutes=current_app.config["LOGIN_WINDOW_MINUTES"])
    count = LoginAttempt.query.filter(LoginAttempt.identifier == identifier,
                                      LoginAttempt.attempted_at >= window).count()
    return count >= current_app.config["LOGIN_MAX_ATTEMPTS"]


@bp.route("/", methods=["GET"])
def index():
    if g.get("user"):
        return redirect(url_for("dashboard.home"))
    return redirect(url_for("auth.login"))


@bp.route("/login", methods=["GET", "POST"])
def login():
    if g.get("user"):
        return redirect(url_for("dashboard.home"))
    errors = {}
    identifier = ""
    if request.method == "POST":
        identifier = request.form.get("identifier", "").strip().lower()
        password = request.form.get("password", "")
        if not identifier:
            errors["identifier"] = "Enter your email or username."
        if not password:
            errors["password"] = "Enter your password."
        if not errors:
            if too_many_attempts(identifier):
                errors["form"] = "Too many failed attempts. Try again in 15 minutes."
            else:
                user = User.query.filter((User.email == identifier) | (User.username == identifier)).first()
                if user and user.check_password(password):
                    LoginAttempt.query.filter_by(identifier=identifier).delete()
                    db.session.commit()
                    session.clear()
                    session.permanent = True
                    session["user_id"] = user.id
                    flash(f"Welcome back, {user.username}.", "success")
                    return redirect(url_for("dashboard.home"))
                db.session.add(LoginAttempt(identifier=identifier))
                db.session.commit()
                errors["form"] = "Incorrect email/username or password."
    return render_template("auth/login.html", errors=errors, identifier=identifier)


@bp.route("/logout", methods=["POST"])
def logout():
    session.clear()
    flash("You have been signed out.", "success")
    return redirect(url_for("auth.login"))