from datetime import date
from decimal import Decimal, InvalidOperation
from flask import Blueprint, render_template, request, redirect, url_for, flash
from ..extensions import db
from ..models import Fine, Member
from ..security import librarian_required

bp = Blueprint("fines", __name__, url_prefix="/fines")


@bp.route("/")
@librarian_required
def list_fines():
    status = request.args.get("status", "")
    query = Fine.query.join(Member)
    if status in ("paid", "unpaid"):
        query = query.filter(Fine.status == status)
    fines = query.order_by(Fine.id.desc()).all()
    return render_template("fines/list.html", fines=fines, status=status)


@bp.route("/new", methods=["GET", "POST"])
@librarian_required
def add_fine():
    members = Member.query.order_by(Member.full_name).all()
    errors, data = {}, {}
    if request.method == "POST":
        data = {k: request.form.get(k, "").strip() for k in ("member_id", "amount", "reason")}
        member = db.session.get(Member, int(data["member_id"] or 0))
        try:
            amount = Decimal(data["amount"]).quantize(Decimal("0.01"))
            if amount <= 0:
                errors["amount"] = "Amount must be greater than zero."
        except (InvalidOperation, ValueError):
            errors["amount"] = "Enter a valid amount."
            amount = None
        if not member:
            errors["member_id"] = "Choose a member."
        if not data["reason"]:
            errors["reason"] = "A reason is required (for example, lost or damaged book)."
        if not errors:
            db.session.add(Fine(member_id=member.id, amount=amount, reason=data["reason"],
                                status="unpaid", created_date=date.today()))
            db.session.commit()
            flash("Manual fine added.", "success")
            return redirect(url_for("fines.list_fines"))
    return render_template("fines/form.html", members=members, errors=errors, data=data)


@bp.route("/<int:fine_id>/pay", methods=["POST"])
@librarian_required
def pay_fine(fine_id):
    fine = Fine.query.get_or_404(fine_id)
    if fine.status == "unpaid":
        fine.status = "paid"
        fine.paid_date = date.today()
        db.session.commit()
        flash(f"Fine of {fine.amount} marked as paid.", "success")
    return redirect(url_for("fines.list_fines"))


@bp.route("/<int:fine_id>/delete", methods=["POST"])
@librarian_required
def delete_fine(fine_id):
    fine = Fine.query.get_or_404(fine_id)
    if fine.status != "unpaid" or fine.return_id is not None:
        flash("Only unpaid manual fines created in error can be deleted.", "error")
        return redirect(url_for("fines.list_fines"))
    db.session.delete(fine)
    db.session.commit()
    flash("Fine deleted.", "success")
    return redirect(url_for("fines.list_fines"))