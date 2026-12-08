/* Returns: record a return, preview fine, confirm, reverse. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "returns.html");

  var root = document.getElementById("page");
  var params = new URLSearchParams(location.search);
  var mode = params.get("mode") || "list";

  function bookTitle(d, id) { var b = d.books.find(function (x) { return x.id === id; }); return b ? b.title : "—"; }
  function memberName(d, issue) { var m = d.members.find(function (x) { return x.id === issue.member_id; }); return m ? m.full_name : "—"; }

  function renderList() {
    var db = LibDB.load();
    var list = db.returns.slice().sort(function (a, b) { return b.id - a.id; });
    var rows = list.map(function (r) {
      var issue = db.issues.find(function (i) { return i.id === r.issue_id; }) || {};
      return '<tr><td data-label="Book">' + LibDB.escape(bookTitle(db, issue.book_id)) + '</td>' +
        '<td data-label="Member">' + LibDB.escape(memberName(db, issue)) + '</td>' +
        '<td data-label="Returned">' + LibDB.fmtDate(r.return_date) + '</td>' +
        '<td data-label="Days late">' + r.days_late + '</td>' +
        '<td data-label="Fine">' + LibDB.money(r.fine_amount) + '</td>' +
        '<td class="row-actions"><button class="btn btn-small btn-danger" type="button" data-reverse="' + r.id + '">Delete</button></td></tr>';
    }).join("");

    root.innerHTML =
      '<header class="page-head"><h1>Returns</h1><a class="btn btn-primary" href="returns.html?mode=new">Record return</a></header>' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Recorded returns</caption>' +
          '<thead><tr><th scope="col">Book</th><th scope="col">Member</th><th scope="col">Returned</th><th scope="col">Days late</th><th scope="col">Fine</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>' +
          "<tbody>" + rows + "</tbody></table></div>"
        : '<div class="empty"><p>No returns recorded yet.</p></div>');

    root.querySelectorAll("[data-reverse]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-reverse"), 10);
        LibUI.confirmDialog("Reverse this return? The loan becomes active again and any fine is removed.", "Reverse").then(function (yes) {
          if (!yes) return;
          LibDB.update(function (d) {
            var ret = d.returns.find(function (x) { return x.id === id; });
            var issue = d.issues.find(function (x) { return x.id === ret.issue_id; });
            issue.status = "issued";
            var bk = d.books.find(function (b) { return b.id === issue.book_id; });
            if (bk) bk.available_copies -= 1;
            d.fines = d.fines.filter(function (f) { return f.return_id !== id; });
            d.returns = d.returns.filter(function (x) { return x.id !== id; });
          });
          LibUI.flash("Return reversed. The loan is active again and the fine was removed.", "success");
          renderList();
        });
      });
    });
  }

  function renderNew() {
    var db = LibDB.load();
    var active = db.issues.filter(function (i) { return i.status === "issued"; })
      .sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; });
    if (!active.length) {
      root.innerHTML = '<header class="page-head"><h1>Record a return</h1></header><div class="empty"><p>There are no active loans to return.</p></div>';
      return;
    }
    root.innerHTML =
      '<header class="page-head"><h1>Record a return</h1></header>' +
      '<form class="card form-card" id="return-form" novalidate><div class="form-grid">' +
      '<div class="field"><label for="issue_id">Active loan</label><select id="issue_id" required>' +
      active.map(function (i) {
        return '<option value="' + i.id + '">' + LibDB.escape(bookTitle(db, i.book_id)) + " · " + LibDB.escape(memberName(db, i)) + " · due " + LibDB.fmtDate(i.due_date) + "</option>";
      }).join("") +
      '</select></div>' +
      '<div class="field"><label for="return_date">Return date</label><input id="return_date" type="date" required value="' + LibDB.today() + '"><p class="field-error" id="return_date-error" hidden></p></div>' +
      '</div><p class="hint">Next you will see the days late and fine before saving.</p>' +
      '<div class="form-actions"><a class="btn btn-ghost" href="returns.html">Cancel</a><button class="btn btn-primary" type="submit">Check fine</button></div></form>';

    document.getElementById("return-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var issueId = parseInt(document.getElementById("issue_id").value, 10);
      var rdate = document.getElementById("return_date").value;
      LibUI.setError("return_date-error", rdate ? "" : "Enter a valid return date.");
      if (!rdate) return;
      location.href = "returns.html?mode=preview&issue=" + issueId + "&date=" + rdate;
    });
  }

  function renderPreview() {
    var db = LibDB.load();
    var issue = db.issues.find(function (i) { return i.id === parseInt(params.get("issue"), 10); });
    var rdate = params.get("date");
    if (!issue || issue.status !== "issued") {
      LibUI.flash("This loan is not active.", "error");
      location.href = "returns.html?mode=new"; return;
    }
    var calc = LibDB.calcFine(issue.due_date, rdate, db.settings);
    root.innerHTML =
      '<header class="page-head"><h1>Confirm return</h1></header>' +
      '<section class="card form-card" aria-labelledby="calc-h"><h2 id="calc-h" class="sr-only">Fine calculation</h2>' +
      '<dl class="detail-list">' +
      '<dt>Book</dt><dd>' + LibDB.escape(bookTitle(db, issue.book_id)) + '</dd>' +
      '<dt>Member</dt><dd>' + LibDB.escape(memberName(db, issue)) + '</dd>' +
      '<dt>Due date</dt><dd>' + LibDB.fmtDate(issue.due_date) + '</dd>' +
      '<dt>Return date</dt><dd>' + LibDB.fmtDate(rdate) + '</dd>' +
      '<dt>Days late</dt><dd>' + calc.days + '</dd>' +
      '<dt>Fine to add</dt><dd><strong>' + LibDB.money(calc.amount) + '</strong></dd></dl>' +
      '<div class="form-actions"><a class="btn btn-ghost" href="returns.html?mode=new">Go back</a>' +
      '<button class="btn btn-primary" type="button" id="save-return">Save return</button></div></section>';

    document.getElementById("save-return").addEventListener("click", function () {
      LibDB.update(function (d) {
        var iss = d.issues.find(function (x) { return x.id === issue.id; });
        var c = LibDB.calcFine(iss.due_date, rdate, d.settings);
        iss.status = "returned";
        var bk = d.books.find(function (b) { return b.id === iss.book_id; });
        if (bk) bk.available_copies += 1;
        var retId = LibDB.uid(d.returns);
        d.returns.push({ id: retId, issue_id: iss.id, return_date: rdate, days_late: c.days, fine_amount: c.amount });
        if (c.amount > 0) {
          d.fines.push({ id: LibDB.uid(d.fines), member_id: iss.member_id, return_id: retId, amount: c.amount,
            reason: "Late return: " + c.days + " day(s)", status: "unpaid", created_date: LibDB.today(), paid_date: null });
        }
      });
      LibUI.flash(calc.amount > 0 ? "Return recorded. " + calc.days + " day(s) late, fine of " + LibDB.money(calc.amount) + " added." : "Return recorded on time. No fine.", "success");
      location.href = "returns.html";
    });
  }

  if (mode === "new") renderNew();
  else if (mode === "preview") renderPreview();
  else renderList();
})();