/* Loans: list, issue, change due date, delete. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "loans.html");

  var root = document.getElementById("page");
  var params = new URLSearchParams(location.search);
  var mode = params.get("mode") || "list";
  var editId = parseInt(params.get("id"), 10) || null;

  function label(db, i) {
    var b = db.books.find(function (x) { return x.id === i.book_id; });
    var m = db.members.find(function (x) { return x.id === i.member_id; });
    return { book: b ? b.title : "—", member: m ? m.full_name : "—", memberRow: m, bookRow: b };
  }

  function renderList() {
    var db = LibDB.load();
    var today = LibDB.today();
    var q = (params.get("q") || "").toLowerCase();
    var status = params.get("status") || "";
    var list = db.issues.filter(function (i) {
      var l = label(db, i);
      if (q && (l.book + " " + l.member).toLowerCase().indexOf(q) === -1) return false;
      if (status === "overdue") return i.status === "issued" && i.due_date < today;
      if (status === "issued" || status === "returned") return i.status === status;
      return true;
    }).sort(function (a, b) { return b.id - a.id; });

    var rows = list.map(function (i) {
      var l = label(db, i);
      var badge = i.status === "returned" ? '<span class="badge">Returned</span>'
        : (i.due_date < today ? '<span class="badge badge-pink">Overdue</span>' : '<span class="badge badge-blue">Active</span>');
      return '<tr><td data-label="Book">' + LibDB.escape(l.book) + '</td>' +
        '<td data-label="Member">' + LibDB.escape(l.member) + '</td>' +
        '<td data-label="Issued">' + LibDB.fmtDate(i.issue_date) + '</td>' +
        '<td data-label="Due">' + LibDB.fmtDate(i.due_date) + '</td>' +
        '<td data-label="Status">' + badge + '</td>' +
        '<td class="row-actions">' +
        (i.status === "issued" ? '<a class="btn btn-small" href="loans.html?mode=edit&id=' + i.id + '">Change due date</a>' : "") +
        '<button class="btn btn-small btn-danger" type="button" data-delete="' + i.id + '">Delete</button></td></tr>';
    }).join("");

    root.innerHTML =
      '<header class="page-head"><h1>Loans</h1><a class="btn btn-primary" href="loans.html?mode=issue">Issue book</a></header>' +
      '<form class="toolbar" id="filters" role="search">' +
      '<div class="field"><label for="q">Search</label><input id="q" name="q" type="search" value="' + LibDB.escape(params.get("q") || "") + '" placeholder="Member or book title"></div>' +
      '<div class="field"><label for="status">Status</label><select id="status" name="status"><option value="">All</option>' +
      '<option value="issued"' + (status === "issued" ? " selected" : "") + '>Active</option>' +
      '<option value="overdue"' + (status === "overdue" ? " selected" : "") + '>Overdue</option>' +
      '<option value="returned"' + (status === "returned" ? " selected" : "") + '>Returned</option></select></div>' +
      '<button class="btn btn-ghost" type="submit">Apply</button></form>' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Book loans</caption>' +
          '<thead><tr><th scope="col">Book</th><th scope="col">Member</th><th scope="col">Issued</th><th scope="col">Due</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>' +
          "<tbody>" + rows + "</tbody></table></div>"
        : '<div class="empty"><p>No loans to show yet.</p></div>');

    document.getElementById("filters").addEventListener("submit", function (e) {
      e.preventDefault();
      location.search = new URLSearchParams({ q: e.target.q.value.trim(), status: e.target.status.value }).toString();
    });

    root.querySelectorAll("[data-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-delete"), 10);
        LibUI.confirmDialog("Delete this loan record? Use only for mistakes.").then(function (yes) {
          if (!yes) return;
          LibDB.update(function (d) {
            var it = d.issues.find(function (x) { return x.id === id; });
            if (it && it.status === "issued") {
              var bk = d.books.find(function (b) { return b.id === it.book_id; });
              if (bk) bk.available_copies += 1;
            }
            d.issues = d.issues.filter(function (x) { return x.id !== id; });
          });
          LibUI.flash("Loan record deleted and availability restored.", "success");
          renderList();
        });
      });
    });
  }

  function renderIssue() {
    var db = LibDB.load();
    var books = db.books.filter(function (b) { return b.available_copies > 0; });
    var members = db.members;
    root.innerHTML =
      '<header class="page-head"><h1>Issue a book</h1></header>' +
      '<form class="card form-card" id="issue-form" novalidate>' +
      '<p class="flash flash-error" id="form-alert" role="alert" hidden></p>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="member_id">Member</label><select id="member_id" name="member_id" required><option value="">Choose a member</option>' +
      members.map(function (m) { return '<option value="' + m.id + '">' + LibDB.escape(m.full_name) + " (" + m.status + ")</option>"; }).join("") +
      '</select><p class="field-error" id="member_id-error" hidden></p></div>' +
      '<div class="field"><label for="book_id">Book</label><select id="book_id" name="book_id" required><option value="">Choose a book</option>' +
      books.map(function (b) { return '<option value="' + b.id + '">' + LibDB.escape(b.title) + " (" + b.available_copies + " available)</option>"; }).join("") +
      '</select><p class="field-error" id="book_id-error" hidden></p></div></div>' +
      '<p class="hint">Loan period: ' + db.settings.loan_days + ' days. The due date is set automatically.</p>' +
      '<div class="form-actions"><a class="btn btn-ghost" href="loans.html">Cancel</a><button class="btn btn-primary" type="submit">Issue book</button></div></form>';

    document.getElementById("issue-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var form = e.target;
      LibUI.clearErrors(form);
      document.getElementById("form-alert").hidden = true;
      var mid = parseInt(form.member_id.value, 10), bid = parseInt(form.book_id.value, 10);
      var errors = {};
      if (!mid) errors.member_id = "Choose a member.";
      if (!bid) errors.book_id = "Choose a book.";
      if (Object.keys(errors).length) { Object.keys(errors).forEach(function (k) { LibUI.setError(k + "-error", errors[k]); }); return; }

      var result = LibDB.update(function (d) {
        var m = d.members.find(function (x) { return x.id === mid; });
        var b = d.books.find(function (x) { return x.id === bid; });
        if (m.status === "suspended") return { error: "This member is suspended and cannot issue books." };
        var unpaid = d.fines.filter(function (f) { return f.member_id === mid && f.status === "unpaid"; })
          .reduce(function (s, f) { return s + f.amount; }, 0);
        if (unpaid > 0) return { error: "This member has unpaid fines of " + LibDB.money(unpaid) + ". Clear them before issuing." };
        var active = d.issues.filter(function (i) { return i.member_id === mid && i.status === "issued"; }).length;
        if (active >= d.settings.max_loans) return { error: "This member already has " + active + " active loans (limit " + d.settings.max_loans + ")." };
        if (b.available_copies < 1) return { error: "No copies of this book are available." };
        b.available_copies -= 1;
        var iss = { id: LibDB.uid(d.issues), book_id: bid, member_id: mid, issue_date: LibDB.today(), due_date: LibDB.addDays(d.settings.loan_days), status: "issued" };
        d.issues.push(iss);
        return { due: iss.due_date, book: b.title, member: m.full_name };
      });
      if (result.error) {
        var alertBox = document.getElementById("form-alert");
        alertBox.textContent = result.error; alertBox.hidden = false; return;
      }
      LibUI.flash("Issued “" + result.book + "” to " + result.member + ". Due " + LibDB.fmtDate(result.due) + ".", "success");
      location.href = "loans.html";
    });
  }

  function renderEdit(issue) {
    var db = LibDB.load();
    var l = label(db, issue);
    root.innerHTML =
      '<header class="page-head"><h1>Change due date</h1></header>' +
      '<form class="card form-card" id="edit-form" novalidate>' +
      '<p><strong>' + LibDB.escape(l.book) + '</strong> · ' + LibDB.escape(l.member) + '</p>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="due_date">New due date</label><input id="due_date" type="date" required value="' + issue.due_date + '"><p class="field-error" id="due_date-error" hidden></p></div>' +
      '<div class="field"><label for="reason">Reason</label><input id="reason" required placeholder="For example, member on holiday"><p class="field-error" id="reason-error" hidden></p></div>' +
      '</div><div class="form-actions"><a class="btn btn-ghost" href="loans.html">Cancel</a><button class="btn btn-primary" type="submit">Save due date</button></div></form>';

    document.getElementById("edit-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var form = e.target;
      LibUI.clearErrors(form);
      var due = form.due_date.value, reason = form.reason.value.trim();
      if (!due) LibUI.setError("due_date-error", "Enter a valid date.");
      else if (due < issue.issue_date) LibUI.setError("due_date-error", "Due date cannot be before the issue date.");
      if (!reason) LibUI.setError("reason-error", "Give a reason for changing the due date.");
      if (!due || due < issue.issue_date || !reason) return;
      LibDB.update(function (d) {
        var it = d.issues.find(function (x) { return x.id === issue.id; });
        it.due_date = due;
      });
      LibUI.flash("Due date updated.", "success");
      location.href = "loans.html";
    });
  }

  if (mode === "issue") renderIssue();
  else if (mode === "edit") {
    var it = LibDB.load().issues.find(function (x) { return x.id === editId; });
    if (!it) { LibUI.flash("Loan not found.", "error"); location.href = "loans.html"; }
    else renderEdit(it);
  } else renderList();
})();