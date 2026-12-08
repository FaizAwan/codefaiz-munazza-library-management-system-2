from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from flask import current_app
from .extensions import db
from .models import Setting, Issue, Fine, Return


def get_setting(key, default):
    row = db.session.get(Setting, key)
    return row.value if row else str(default)


def loan_days():
    return int(get_setting("loan_days", current_app.config["DEFAULT_LOAN_DAYS"]))


def max_loans():
    return int(get_setting("max_loans", current_app.config["MAX_ACTIVE_LOANS"]))


def daily_rate():
    return Decimal(get_setting("daily_rate", current_app.config["DAILY_FINE_RATE"]))


def fine_cap():
    raw = get_setting("fine_cap", "")
    return Decimal(raw) if raw else None


def calculate_fine(due_date, return_date):
    """Whole days late x daily rate, zero if on time, capped if a cap is set."""
    days_late = max((return_date - due_date).days, 0)
    amount = (daily_rate() * days_late).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    cap = fine_cap()
    if cap is not None and amount > cap:
        amount = cap
    return days_late, amount


def member_block_reason(member):
    """Return a human message if the member cannot borrow, else None."""
    if member.status == "suspended":
        return "This member is suspended and cannot issue books."
    unpaid = db.session.query(db.func.coalesce(db.func.sum(Fine.amount), 0)).filter(
        Fine.member_id == member.id, Fine.status == "unpaid").scalar()
    if unpaid and Decimal(unpaid) > 0:
        return f"This member has unpaid fines of {Decimal(unpaid):.2f}. Clear them before issuing."
    active = Issue.query.filter_by(member_id=member.id, status="issued").count()
    if active >= max_loans():
        return f"This member already has {active} active loans (limit {max_loans()})."
    return None


def create_fine_for_return(ret, member):
    if ret.fine_amount > 0:
        fine = Fine(member_id=member.id, return_id=ret.id, amount=ret.fine_amount,
                    reason=f"Late return: {ret.days_late} day(s)", status="unpaid",
                    created_date=date.today())
        db.session.add(fine)
        return fine
    return None