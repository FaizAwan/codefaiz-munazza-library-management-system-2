from datetime import date
from flask import Blueprint, render_template, request, redirect, url_for, flash
from ..extensions import db
from ..models import Issue, Return, Fine
from ..security import librarian_required
from ..services import calculate_fine, create_fine_for_return

bp = Blueprint("returns", __name__, url_prefix="/returns")


@bp.route("/")
@librarian_required
def list_returns():
    returns = Return.query.order_by(Return.id.desc()).all()
    return render_template("returns/list.html", returns=returns)


@bp.route("/preview", methods=["POST"])
@librarian_required
def preview():
    """Show the fine calculation before saving, so the librarian can check it."""
    issue = db.session.get(Issue, int(request.form.get("issue_id") or 0))
    try:
        return_date = date.fromisoformat(request.form.get("return_date", ""))
    except ValueError:
        flash("Enter a valid return date.", "error")
        return redirect(url_for("returns.new_return"))
    if not issue or issue.status != "issued":
        flash("Choose an active loan.", "error")
        return redirect(url_for("returns.new_return"))
    days_late, amount = calculate_fine(issue.due_date, return_date)
    return render_template("returns/preview.html", issue=issue, return_date=return_date,
                           days_late=days_late, amount=amount)


@bp.route("/new", methods=["GET", "POST"])
@librarian_required
def new_return():
    active = Issue.query.filter_by(status="issued").join(Issue.book).order_by(Issue.due_date).all()
    return render_template("returns/form.html", active=active, today=date.today())


@bp.route("/confirm", methods=["POST"])
@librarian_required
def confirm_return():
    issue = db.session.get(Issue, int(request.form.get("issue_id") or 0))
    return_date = date.fromisoformat(request.form.get("return_date"))
    if not issue or issue.status != "issued":
        flash("This loan is no longer active.", "error")
        return redirect(url_for("returns.new_return"))
    days_late, amount = calculate_fine(issue.due_date, return_date)
    ret = Return(issue_id=issue.id, return_date=return_date, days_late=days_late, fine_amount=amount)
    issue.status = "returned"
    issue.book.available_copies += 1
    db.session.add(ret)
    db.session.flush()
    create_fine_for_return(ret, issue.member)
    db.session.commit()
    if amount > 0:
        flash(f"Return recorded. {days_late} day(s) late, fine of {amount} added.", "success")
    else:
        flash("Return recorded on time. No fine.", "success")
    return redirect(url_for("returns.list_returns"))


@bp.route("/<int:return_id>/delete", methods=["POST"])
@librarian_required
def delete_return(return_id):
    ret = Return.query.get_or_404(return_id)
    issue = ret.issue
    issue.status = "issued"
    issue.book.available_copies -= 1
    Fine.query.filter_by(return_id=ret.id).delete()
    db.session.delete(ret)
    db.session.commit()
    flash("Return reversed. The loan is active again and the fine was removed.", "success")
    return redirect(url_for("returns.list_returns"))