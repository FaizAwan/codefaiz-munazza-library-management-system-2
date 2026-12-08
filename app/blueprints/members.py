import re
from datetime import date
from flask import Blueprint, render_template, request, redirect, url_for, flash
from werkzeug.security import generate_password_hash
from ..extensions import db
from ..models import Member, User, Issue, Fine
from ..security import librarian_required

bp = Blueprint("members", __name__, url_prefix="/members")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def validate(form, existing_id=None):
    errors = {}
    data = {k: form.get(k, "").strip() for k in ("full_name", "email", "phone", "address", "status")}
    data["email"] = data["email"].lower()
    if not data["full_name"]:
        errors["full_name"] = "Full name is required."
    if not EMAIL_RE.match(data["email"]):
        errors["email"] = "Enter a valid email address."
    elif Member.query.filter(Member.email == data["email"], Member.id != (existing_id or 0)).first():
        errors["email"] = "A member with this email already exists."
    if data["status"] not in ("active", "suspended"):
        data["status"] = "active"
    return data, errors


@bp.route("/")
@librarian_required
def list_members():
    q = request.args.get("q", "").strip()
    status = request.args.get("status", "")
    query = Member.query
    if q:
        like = f"%{q}%"
        query = query.filter(db.or_(Member.full_name.ilike(like), Member.email.ilike(like),
                                    Member.phone.ilike(like)))
    if status in ("active", "suspended"):
        query = query.filter(Member.status == status)
    members = query.order_by(Member.full_name).all()
    return render_template("members/list.html", members=members, q=q, status=status)


@bp.route("/new", methods=["GET", "POST"])
@librarian_required
def add_member():
    errors, data = {}, {}
    if request.method == "POST":
        data, errors = validate(request.form)
        password = request.form.get("password", "")
        if len(password) < 8:
            errors["password"] = "Temporary password must be at least 8 characters."
        if not errors:
            username = data["email"].split("@")[0]
            base, n = username, 1
            while User.query.filter_by(username=username).first():
                n += 1
                username = f"{base}{n}"
            user = User(username=username, email=data["email"], role="member")
            user.set_password(password)
            db.session.add(user)
            db.session.flush()
            member = Member(user_id=user.id, full_name=data["full_name"], email=data["email"],
                            phone=data["phone"], address=data["address"], status=data["status"],
                            start_date=date.today())
            db.session.add(member)
            db.session.commit()
            flash(f"Member added. Login username: {username}", "success")
            return redirect(url_for("members.list_members"))
    return render_template("members/form.html", member=None, errors=errors, data=data,
                           title="Add a member")


@bp.route("/<int:member_id>/edit", methods=["GET", "POST"])
@librarian_required
def edit_member(member_id):
    member = Member.query.get_or_404(member_id)
    errors, data = {}, {}
    if request.method == "POST":
        data, errors = validate(request.form, existing_id=member.id)
        if not errors:
            member.full_name = data["full_name"]
            member.email = data["email"]
            member.phone = data["phone"]
            member.address = data["address"]
            member.status = data["status"]
            if member.user:
                member.user.email = data["email"]
            db.session.commit()
            flash("Member updated.", "success")
            return redirect(url_for("members.list_members"))
    return render_template("members/form.html", member=member, errors=errors, data=data,
                           title="Edit member")


@bp.route("/<int:member_id>/delete", methods=["POST"])
@librarian_required
def delete_member(member_id):
    member = Member.query.get_or_404(member_id)
    if Issue.query.filter_by(member_id=member.id, status="issued").count():
        flash("Cannot delete: this member has active loans.", "error")
        return redirect(url_for("members.list_members"))
    unpaid = Fine.query.filter_by(member_id=member.id, status="unpaid").count()
    if unpaid:
        flash("Cannot delete: this member has unpaid fines.", "error")
        return redirect(url_for("members.list_members"))
    user = member.user
    db.session.delete(member)
    if user:
        db.session.delete(user)
    db.session.commit()
    flash("Member deleted.", "success")
    return redirect(url_for("members.list_members"))