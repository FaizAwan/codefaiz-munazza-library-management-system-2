import re
from datetime import date
from flask import Blueprint, render_template, request, redirect, url_for, flash
from ..extensions import db
from ..models import Book, Issue
from ..security import librarian_required

bp = Blueprint("books", __name__, url_prefix="/books")
ISBN_RE = re.compile(r"^(?:\d{9}[\dX]|\d{13})$")
CATEGORIES = ["Fiction", "Non-fiction", "Science", "History", "Children", "Reference", "Technology", "Other"]


def validate(form, existing_id=None):
    errors = {}
    data = {k: form.get(k, "").strip() for k in
            ("isbn", "title", "author", "publisher", "category", "publication_year",
             "total_copies", "shelf_location")}
    isbn = data["isbn"].replace("-", "").replace(" ", "")
    data["isbn"] = isbn
    if not ISBN_RE.match(isbn):
        errors["isbn"] = "ISBN must be 10 or 13 digits."
    elif Book.query.filter(Book.isbn == isbn, Book.id != (existing_id or 0)).first():
        errors["isbn"] = "A book with this ISBN already exists."
    for field, label in (("title", "Title"), ("author", "Author"), ("category", "Category")):
        if not data[field]:
            errors[field] = f"{label} is required."
    try:
        year = int(data["publication_year"])
        if not 1450 <= year <= date.today().year:
            errors["publication_year"] = "Enter a valid publication year."
    except ValueError:
        errors["publication_year"] = "Enter a valid publication year."
        year = 0
    try:
        copies = int(data["total_copies"])
        if copies < 1:
            errors["total_copies"] = "Total copies must be at least 1."
    except ValueError:
        errors["total_copies"] = "Total copies must be a number."
        copies = 1
    data["publication_year"] = year
    data["total_copies"] = copies
    return data, errors


@bp.route("/")
@librarian_required
def list_books():
    q = request.args.get("q", "").strip()
    category = request.args.get("category", "")
    availability = request.args.get("availability", "")
    query = Book.query
    if q:
        like = f"%{q}%"
        query = query.filter(db.or_(Book.title.ilike(like), Book.author.ilike(like),
                                    Book.isbn.ilike(like), Book.category.ilike(like)))
    if category:
        query = query.filter(Book.category == category)
    if availability == "available":
        query = query.filter(Book.available_copies > 0)
    elif availability == "out":
        query = query.filter(Book.available_copies == 0)
    books = query.order_by(Book.title).all()
    return render_template("books/list.html", books=books, q=q, category=category,
                           availability=availability, categories=CATEGORIES)


@bp.route("/new", methods=["GET", "POST"])
@librarian_required
def add_book():
    errors, data = {}, {}
    if request.method == "POST":
        data, errors = validate(request.form)
        if not errors:
            book = Book(**data, available_copies=data["total_copies"], added_date=date.today())
            db.session.add(book)
            db.session.commit()
            flash(f"“{book.title}” was added to the catalogue.", "success")
            return redirect(url_for("books.list_books"))
    return render_template("books/form.html", book=None, errors=errors, data=data,
                           categories=CATEGORIES, title="Add a book")


@bp.route("/<int:book_id>/edit", methods=["GET", "POST"])
@librarian_required
def edit_book(book_id):
    book = Book.query.get_or_404(book_id)
    errors, data = {}, {}
    if request.method == "POST":
        data, errors = validate(request.form, existing_id=book.id)
        if not errors:
            on_loan = book.total_copies - book.available_copies
            if data["total_copies"] < on_loan:
                errors["total_copies"] = f"{on_loan} copies are on loan, so total cannot be lower."
            else:
                book.isbn = data["isbn"]
                book.title = data["title"]
                book.author = data["author"]
                book.publisher = data["publisher"]
                book.category = data["category"]
                book.publication_year = data["publication_year"]
                book.shelf_location = data["shelf_location"]
                book.available_copies += data["total_copies"] - book.total_copies
                book.total_copies = data["total_copies"]
                db.session.commit()
                flash("Book details updated.", "success")
                return redirect(url_for("books.list_books"))
    return render_template("books/form.html", book=book, errors=errors, data=data,
                           categories=CATEGORIES, title="Edit book")


@bp.route("/<int:book_id>/delete", methods=["POST"])
@librarian_required
def delete_book(book_id):
    book = Book.query.get_or_404(book_id)
    active = Issue.query.filter_by(book_id=book.id, status="issued").count()
    if active:
        flash(f"“{book.title}” cannot be deleted: {active} copy(ies) are currently on loan. "
              "Return them first.", "error")
        return redirect(url_for("books.list_books"))
    db.session.delete(book)
    db.session.commit()
    flash("Book deleted.", "success")
    return redirect(url_for("books.list_books"))