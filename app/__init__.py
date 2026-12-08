from flask import Flask, render_template
from config import Config
from .extensions import db, csrf


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    csrf.init_app(app)

    from .security import register_security
    register_security(app)

    from .blueprints.auth import bp as auth_bp
    from .blueprints.dashboard import bp as dashboard_bp
    from .blueprints.books import bp as books_bp
    from .blueprints.members import bp as members_bp
    from .blueprints.issues import bp as issues_bp
    from .blueprints.returns import bp as returns_bp
    from .blueprints.fines import bp as fines_bp
    from .blueprints.reports import bp as reports_bp
    from .blueprints.member_portal import bp as portal_bp

    for blueprint in (auth_bp, dashboard_bp, books_bp, members_bp, issues_bp,
                      returns_bp, fines_bp, reports_bp, portal_bp):
        app.register_blueprint(blueprint)

    @app.errorhandler(403)
    def forbidden(e):
        return render_template("errors/403.html"), 403

    @app.errorhandler(404)
    def not_found(e):
        return render_template("errors/404.html"), 404

    @app.errorhandler(500)
    def server_error(e):
        db.session.rollback()
        return render_template("errors/500.html"), 500

    return app