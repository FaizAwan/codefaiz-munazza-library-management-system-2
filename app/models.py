from datetime import datetime, date
from decimal import Decimal
from werkzeug.security import generate_password_hash, check_password_hash
from .extensions import db


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(60), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="member")  # librarian | member
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    member = db.relationship("Member", back_populates="user", uselist=False)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)


class LoginAttempt(db.Model):
    __tablename__ = "login_attempts"
    id = db.Column(db.Integer, primary_key=True)
    identifier = db.Column(db.String(120), index=True, nullable=False)
    attempted_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)


class Book(db.Model):
    __tablename__ = "books"
    id = db.Column(db.Integer, primary_key=True)
    isbn = db.Column(db.String(17), unique=True, nullable=False)
    title = db.Column(db.String(200), nullable=False)
    author = db.Column(db.String(150), nullable=False)
    publisher = db.Column(db.String(150), default="")
    category = db.Column(db.String(80), nullable=False, index=True)
    publication_year = db.Column(db.Integer, nullable=False)
    total_copies = db.Column(db.Integer, nullable=False, default=1)
    available_copies = db.Column(db.Integer, nullable=False, default=1)
    shelf_location = db.Column(db.String(40), default="")
    added_date = db.Column(db.Date, default=date.today)

    @property
    def on_loan(self):
        return self.total_copies - self.available_copies


class Member(db.Model):
    __tablename__ = "members"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True)
    full_name = db.Column(db.String(150), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    phone = db.Column(db.String(30), default="")
    address = db.Column(db.String(255), default="")
    start_date = db.Column(db.Date, default=date.today)
    status = db.Column(db.String(20), nullable=False, default="active")  # active | suspended
    user = db.relationship("User", back_populates="member")


class Issue(db.Model):
    __tablename__ = "issues"
    id = db.Column(db.Integer, primary_key=True)
    book_id = db.Column(db.Integer, db.ForeignKey("books.id"), nullable=False, index=True)
    member_id = db.Column(db.Integer, db.ForeignKey("members.id"), nullable=False, index=True)
    issue_date = db.Column(db.Date, nullable=False, default=date.today)
    due_date = db.Column(db.Date, nullable=False)
    status = db.Column(db.String(20), nullable=False, default="issued")  # issued | returned
    book = db.relationship("Book")
    member = db.relationship("Member")

    @property
    def is_overdue(self):
        return self.status == "issued" and self.due_date < date.today()


class Return(db.Model):
    __tablename__ = "returns"
    id = db.Column(db.Integer, primary_key=True)
    issue_id = db.Column(db.Integer, db.ForeignKey("issues.id"), unique=True, nullable=False)
    return_date = db.Column(db.Date, nullable=False)
    days_late = db.Column(db.Integer, nullable=False, default=0)
    fine_amount = db.Column(db.Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    issue = db.relationship("Issue")


class Fine(db.Model):
    __tablename__ = "fines"
    id = db.Column(db.Integer, primary_key=True)
    member_id = db.Column(db.Integer, db.ForeignKey("members.id"), nullable=False, index=True)
    return_id = db.Column(db.Integer, db.ForeignKey("returns.id"), nullable=True)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    reason = db.Column(db.String(200), default="")
    status = db.Column(db.String(20), nullable=False, default="unpaid")  # unpaid | paid
    created_date = db.Column(db.Date, default=date.today)
    paid_date = db.Column(db.Date, nullable=True)
    member = db.relationship("Member")


class Setting(db.Model):
    __tablename__ = "settings"
    key = db.Column(db.String(60), primary_key=True)
    value = db.Column(db.String(120), nullable=False)