from datetime import date
from flask import Blueprint, render_template, g
from sqlalchemy import func
from ..extensions import db
from ..models import Book, Member, Issue, Fine
from ..security import login_required, librarian_required

bp = Blueprint("dashboard", __name__)


@bp.route("/dashboard")
@login_required
def home():
    if g.user.role == "librarian":
        return librarian_dashboard()
    return redirect_member()


def redirect_member():
    from flask import redirect, url_for
    return redirect(url_for("portal.dashboard"))


@librarian_required
def librarian_dashboard():
    today = date.today()
    month_start = today.replace(day=1)
    total_books = Book.query.count()
    total_copies = db.session.query(func.coalesce(func.sum(Book.total_copies), 0)).scalar()
    available = db.session.query(func.coalesce(func.sum(Book.available_copies), 0)).scalar()
    active_members = Member.query.filter_by(status="active").count()
    active_loans = Issue.query.filter_by(status="issued").count()
    overdue = Issue.query.filter(Issue.status == "issued", Issue.due_date < today).all()
    unpaid_total = db.session.query(func.coalesce(func.sum(Fine.amount), 0)).filter(Fine.status == "unpaid").scalar()
    collected = db.session.query(func.coalesce(func.sum(Fine.amount), 0)).filter(
        Fine.status == "paid", Fine.paid_date >= month_start).scalar()
    recent = Issue.query.order_by(Issue.id.desc()).limit(6).all()
    stats = {
        "total_books": total_books,
        "total_copies": total_copies,
        "on_loan": total_copies - available,
        "available": available,
        "active_members": active_members,
        "active_loans": active_loans,
        "overdue": len(overdue),
        "unpaid_total": unpaid_total,
        "collected": collected,
    }
    return render_template("dashboard/librarian.html", stats=stats, overdue=overdue[:8], recent=recent)