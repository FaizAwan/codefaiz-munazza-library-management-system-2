"""Create tables and load demo data.

Run:  python seed.py
"""
from datetime import date, timedelta
from decimal import Decimal
from app import create_app
from app.extensions import db
from app.models import User, Member, Book, Setting, Issue, Return, Fine


def run():
    app = create_app()
    with app.app_context():
        db.drop_all()
        db.create_all()

        db.session.add_all([
            Setting(key="loan_days", value="14"),
            Setting(key="max_loans", value="5"),
            Setting(key="daily_rate", value="0.50"),
            Setting(key="fine_cap", value=""),
        ])

        librarian = User(username="librarian", email="librarian@library.test", role="librarian")
        librarian.set_password("Librarian123!")
        db.session.add(librarian)

        members_data = [
            ("ada", "ada@library.test", "Ada Lovelace", "Member123!"),
            ("alan", "alan@library.test", "Alan Turing", "Member123!"),
        ]
        members = []
        for username, email, name, pw in members_data:
            u = User(username=username, email=email, role="member")
            u.set_password(pw)
            db.session.add(u)
            db.session.flush()
            m = Member(user_id=u.id, full_name=name, email=email, phone="0700 000 000",
                       address="12 Riverside Road", status="active", start_date=date.today())
            db.session.add(m)
            members.append(m)
        db.session.flush()

        books = [
            Book(isbn="9780141439518", title="Pride and Prejudice", author="Jane Austen",
                 publisher="Penguin", category="Fiction", publication_year=1813,
                 total_copies=3, available_copies=3, shelf_location="F-01"),
            Book(isbn="9780262033848", title="Introduction to Algorithms", author="Cormen et al.",
                 publisher="MIT Press", category="Science", publication_year=2009,
                 total_copies=2, available_copies=2, shelf_location="S-12"),
            Book(isbn="9780140449136", title="The Odyssey", author="Homer",
                 publisher="Penguin", category="History", publication_year=1996,
                 total_copies=2, available_copies=2, shelf_location="H-04"),
        ]
        db.session.add_all(books)
        db.session.flush()

        # One loan due in the past (overdue) and one returned 3 days late
        overdue_issue = Issue(book_id=books[0].id, member_id=members[0].id,
                              issue_date=date.today() - timedelta(days=20),
                              due_date=date.today() - timedelta(days=6), status="issued")
        books[0].available_copies -= 1
        late_issue = Issue(book_id=books[1].id, member_id=members[1].id,
                           issue_date=date.today() - timedelta(days=30),
                           due_date=date.today() - timedelta(days=20), status="returned")
        db.session.add_all([overdue_issue, late_issue])
        db.session.flush()
        ret = Return(issue_id=late_issue.id, return_date=date.today() - timedelta(days=17),
                     days_late=3, fine_amount=Decimal("1.50"))
        db.session.add(ret)
        db.session.flush()
        db.session.add(Fine(member_id=members[1].id, return_id=ret.id, amount=Decimal("1.50"),
                            reason="Late return: 3 day(s)", status="unpaid",
                            created_date=date.today() - timedelta(days=17)))

        db.session.commit()
        print("Database created and seeded.")
        print("Librarian: librarian / Librarian123!")
        print("Member:    ada / Member123!   (and alan / Member123!)")


if __name__ == "__main__":
    run()