from datetime import date
from flask import Blueprint, render_template, request, redirect, url_for, flash, g, abort
from ..extensions import db
from ..models import Book, Issue, Fine
from ..security import role_required

bp = Blueprint("portal", __name__, url_prefix="/me")


@bp.route("/dashboard")
@role_required("member")
def dashboard():
    member = g.user.member
    loans = Issue.query.filter_by(member_id=member.id, status="issued").order_by(Issue.due_date).all()
    unpaid = db.session.query(db.func.coalesce(db.func.sum(Fine.amount), 0)).filter(
        Fine.member_id == member.id, Fine.status == "unpaid").scalar()
    next_due = loans[0].due_date if loans else None
    overdue = sum(1 for l in loans if l.due_date < date.today())
    return render_template("member/dashboard.html", member=member, loans=loans, unpaid=unpaid,
                           next_due=next_due, overdue=overdue)


@bp.route("/catalogue")
@role_required("member")
def catalogue():
    q = request.args.get("q", "").strip()
    query = Book.query
    if q:
        like = f"%{q}%"
        query = query.filter(db.or_(Book.title.ilike(like), Book.author.ilike(like),
                                    Book.isbn.ilike(like), Book.category.ilike(like)))
    return render_template("member/catalogue.html", books=query.order_by(Book.title).all(), q=q)


@bp.route("/loans")
@role_required("member")
def loans():
    history = Issue.query.filter_by(member_id=g.user.member.id).order_by(Issue.id.desc()).all()
    return render_template("member/loans.html", history=history, today=date.today())


@bp.route("/fines")
@role_required("member")
def fines():
    items = Fine.query.filter_by(member_id=g.user.member.id).order_by(Fine.id.desc()).all()
    return render_template("member/fines.html", fines=items)


@bp.route("/profile", methods=["GET", "POST"])
@role_required("member")
def profile():
    member = g.user.member
    errors = {}
    if request.method == "POST":
        phone = request.form.get("phone", "").strip()
        address = request.form.get("address", "").strip()
        if len(phone) > 30:
            errors["phone"] = "Phone number is too long."
        if not errors:
            member.phone = phone
            member.address = address
            db.session.commit()
            flash("Your contact details were updated.", "success")
            return redirect(url_for("portal.profile"))
    return render_template("member/profile.html", member=member, errors=errors)