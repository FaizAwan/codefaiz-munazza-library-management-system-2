from datetime import date, timedelta
from flask import Blueprint, render_template, request, redirect, url_for, flash
from ..extensions import db
from ..models import Book, Member, Issue
from ..security import librarian_required
from ..services import loan_days, member_block_reason

bp = Blueprint("issues", __name__, url_prefix="/issues")


@bp.route("/")
@librarian_required
def list_issues():
    q = request.args.get("q", "").strip()
    status = request.args.get("status", "")
    query = Issue.query.join(Book).join(Member)
    if q:
        like = f"%{q}%"
        query = query.filter(db.or_(Member.full_name.ilike(like), Book.title.ilike(like)))
    if status == "overdue":
        query = query.filter(Issue.status == "issued", Issue.due_date < date.today())
    elif status in ("issued", "returned"):
        query = query.filter(Issue.status == status)
    issues = query.order_by(Issue.id.desc()).all()
    return render_template("issues/list.html", issues=issues, q=q, status=status, today=date.today())


@bp.route("/new", methods=["GET", "POST"])
@librarian_required
def issue_book():
    books = Book.query.filter(Book.available_copies > 0).order_by(Book.title).all()
    members = Member.query.order_by(Member.full_name).all()
    errors, data = {}, {}
    if request.method == "POST":
        member = db.session.get(Member, int(request.form.get("member_id") or 0))
        book = db.session.get(Book, int(request.form.get("book_id") or 0))
        if not member:
            errors["member_id"] = "Choose a member."
        if not book:
            errors["book_id"] = "Choose a book."
        if member and book and not errors:
            reason = member_block_reason(member)
            if reason:
                errors["form"] = reason
            elif book.available_copies < 1:
                errors["book_id"] = "No copies of this book are available."
            else:
                issue = Issue(book_id=book.id, member_id=member.id, issue_date=date.today(),
                              due_date=date.today() + timedelta(days=loan_days()), status="issued")
                book.available_copies -= 1
                db.session.add(issue)
                db.session.commit()
                flash(f"Issued “{book.title}” to {member.full_name}. Due {issue.due_date:%d %b %Y}.", "success")
                return redirect(url_for("issues.list_issues"))
    return render_template("issues/form.html", books=books, members=members, errors=errors,
                           loan_days=loan_days())


@bp.route("/<int:issue_id>/edit", methods=["GET", "POST"])
@librarian_required
def edit_issue(issue_id):
    issue = Issue.query.get_or_404(issue_id)
    errors = {}
    if request.method == "POST":
        try:
            new_due = date.fromisoformat(request.form.get("due_date", ""))
            reason = request.form.get("reason", "").strip()
            if new_due < issue.issue_date:
                errors["due_date"] = "Due date cannot be before the issue date."
            if not reason:
                errors["reason"] = "Give a reason for changing the due date."
        except ValueError:
            errors["due_date"] = "Enter a valid date."
        if not errors:
            issue.due_date = new_due
            db.session.commit()
            flash("Due date updated.", "success")
            return redirect(url_for("issues.list_issues"))
    return render_template("issues/edit.html", issue=issue, errors=errors)


@bp.route("/<int:issue_id>/delete", methods=["POST"])
@librarian_required
def delete_issue(issue_id):
    issue = Issue.query.get_or_404(issue_id)
    if request.form.get("confirm") != "yes":
        flash("Please confirm deletion.", "error")
        return redirect(url_for("issues.list_issues"))
    if issue.status == "issued":
        issue.book.available_copies += 1
    db.session.delete(issue)
    db.session.commit()
    flash("Loan record deleted and availability restored.", "success")
    return redirect(url_for("issues.list_issues"))