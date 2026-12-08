# Riverside Library Management System (Flask)

A light blue and light pink library app: books, members, loans, returns, fines, dashboards and printable reports.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python seed.py                   # creates library.db and demo data
python run.py                    # open http://127.0.0.1:5000
```

## Demo accounts

| Role      | Username  | Password       |
|-----------|-----------|----------------|
| Librarian | librarian | Librarian123!  |
| Member    | ada       | Member123!     |
| Member    | alan      | Member123!     |

Change `SECRET_KEY` with an environment variable before deploying.

## Rules

- Default loan period: 14 days. Maximum 5 active loans per member (settings table).
- Late fine = whole days late × 0.50 (daily rate, optional cap in settings).
- Logins lock out after 5 failed attempts in 15 minutes.
- Librarians can manage everything; members only see their own dashboard, catalogue (read-only), loans, fines and profile. Forbidden URLs return a 403 page.

## Project layout

- `app/` application factory, models, services (fine rules), security helpers
- `app/blueprints/` one module per feature
- `app/templates/` Jinja2 templates with a shared `base.html`
- `app/static/css/` design tokens and print stylesheet; `app/static/js/app.js` small enhancements
- `seed.py` creates tables and sample data

## Status

Phases 1 to 7 are wired up: login, books, members, loans, returns with the fine preview, fines, dashboard and printable report. Edit and delete pages for issues and returns are included, and member pages are read-only except profile. Add the remaining edit templates (books and members use the shared form) as you extend the app.