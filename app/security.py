from functools import wraps
from flask import session, redirect, url_for, abort, flash, g
from .models import User


def register_security(app):
    @app.before_request
    def load_user():
        user_id = session.get("user_id")
        g.user = User.query.get(user_id) if user_id else None

    @app.after_request
    def headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["Referrer-Policy"] = "same-origin"
        return response

    @app.context_processor
    def inject_globals():
        return {"current_user": g.get("user"), "library_name": app.config["LIBRARY_NAME"]}


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if g.get("user") is None:
            flash("Please sign in to continue.", "warning")
            return redirect(url_for("auth.login"))
        return view(*args, **kwargs)
    return wrapped


def role_required(*roles):
    def decorator(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            if g.get("user") is None:
                flash("Please sign in to continue.", "warning")
                return redirect(url_for("auth.login"))
            if g.user.role not in roles:
                abort(403)
            return view(*args, **kwargs)
        return wrapped
    return decorator


def librarian_required(view):
    return role_required("librarian")(view)