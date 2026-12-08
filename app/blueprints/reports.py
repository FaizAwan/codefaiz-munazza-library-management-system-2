from datetime import date, datetime
from flask import Blueprint, render_template, request
from ..extensions import db
from ..models import Book, Issue, Return, Fine
from ..security import librarian_required

bp = Blueprint("reports", __name__, url_prefix="/reports")


@bp.route("/")
@librarian_required
def report():
    try:
        start = date.fromisoformat(request.args.get("start", date.today().replace(day=1).isoformat()))
        end = date.fromisoformat(request.args.get("end", date.today().isoformat()))
    except ValueError:
        start = date.today().replace(day=1)
        end = date.today()
    issued = Issue.query.filter(Issue.issue_date.between(start, end)).all()
    returned = Return.query.filter(Return.return_date.between(start, end)).all()
    overdue = Issue.query.filter(Issue.status == "issued", Issue.due_date < date.today()).all()
    books = Book.query.order_by(Book.title).all()
    fines_collected = db.session.query(db.func.coalesce(db.func.sum(Fine.amount), 0)).filter(
        Fine.status == "paid", Fine.paid_date.between(start, end)).scalar()
    fines_outstanding = db.session.query(db.func.coalesce(db.func.sum(Fine.amount), 0)).filter(
        Fine.status == "unpaid").scalar()
    return render_template("reports/report.html", start=start, end=end, issued=issued,
                           returned=returned, overdue=overdue, books=books,
                           fines_collected=fines_collected, fines_outstanding=fines_outstanding,
                           generated=datetime.now())