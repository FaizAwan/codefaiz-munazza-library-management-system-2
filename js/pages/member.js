/* Member portal: dashboard, catalogue, loans, fines, profile. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("member");
  if (!user) return;
  var page = document.body.getAttribute("data-page");
  LibUI.mountLayout(user, page + ".html");

  var root = document.getElementById("page");
  var db = LibDB.load();
  var me = db.members.find(function (m) { return m.id === user.memberId; });
  var today = LibDB.today();
  var params = new URLSearchParams(location.search);

  if (!me) { root.innerHTML = '<div class="empty"><p>Your member record could not be found. Please contact the librarian.</p></div>'; return; }

  function myIssues() { return db.issues.filter(function (i) { return i.member_id === me.id; }); }
  function bookTitle(id) { var b = db.books.find(function (x) { return x.id === id; }); return b ? b.title : "—"; }

  function dashboard() {
    var loans = myIssues().filter(function (i) { return i.status === "issued"; }).sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; });
    var unpaid = db.fines.filter(function (f) { return f.member_id === me.id && f.status === "unpaid"; })
      .reduce(function (s, f) { return s + f.amount; }, 0);
    var overdue = loans.filter(function (l) { return l.due_date < today; }).length;
    root.innerHTML =
      '<header class="page-head"><h1>Hello, ' + LibDB.escape(me.full_name) + '</h1></header>' +
      '<section class="stat-grid">' +
      '<article class="stat"><span>Active loans</span><strong>' + loans.length + '</strong></article>' +
      '<article class="stat"><span>Next due</span><strong>' + (loans[0] ? LibDB.fmtDate(loans[0].due_date) : "—") + '</strong></article>' +
      '<article class="stat stat-pink"><span>Overdue</span><strong>' + overdue + '</strong></article>' +
      '<article class="stat stat-pink"><span>Unpaid fines</span><strong>' + LibDB.money(unpaid) + '</strong></article></section>' +
      '<section class="card"><h2>My current loans</h2>' +
      (loans.length ? '<ul class="plain-list">' + loans.map(function (l) {
        return '<li class="' + (l.due_date < today ? "is-overdue" : "") + '">' + LibDB.escape(bookTitle(l.book_id)) + " · due " + LibDB.fmtDate(l.due_date) + "</li>";
      }).join("") + "</ul>" : '<p class="muted">You have no active loans.</p>') + '</section>';
  }

  function catalogue() {
    var q = (params.get("q") || "").toLowerCase();
    var books = db.books.filter(function (b) {
      return !q || (b.title + " " + b.author + " " + b.isbn + " " + b.category).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return a.title.localeCompare(b.title); });
    root.innerHTML =
      '<header class="page-head"><h1>Book catalogue</h1></header>' +
      '<form class="toolbar" id="filters" role="search"><div class="field"><label for="q">Search</label>' +
      '<input id="q" type="search" value="' + LibDB.escape(params.get("q") || "") + '" placeholder="Title, author, ISBN or category"></div>' +
      '<button class="btn btn-ghost" type="submit">Search</button></form>' +
      (books.length
        ? '<ul class="card-list">' + books.map(function (b) {
          return '<li class="card"><h2 class="h3">' + LibDB.escape(b.title) + '</h2><p class="muted">' + LibDB.escape(b.author) + " · " + LibDB.escape(b.category) + " · " + b.publication_year + "</p>" +
            (b.available_copies > 0 ? '<span class="badge badge-blue">' + b.available_copies + " available</span>" : '<span class="badge badge-pink">All on loan</span>') + "</li>";
        }).join("") + "</ul>"
        : '<div class="empty"><p>No books match your search.</p></div>');
    document.getElementById("filters").addEventListener("submit", function (e) {
      e.preventDefault();
      location.search = new URLSearchParams({ q: e.target.q.value.trim() }).toString();
    });
  }

  function loans() {
    var history = myIssues().sort(function (a, b) { return b.id - a.id; });
    root.innerHTML =
      '<header class="page-head"><h1>My loans</h1></header>' +
      (history.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Your loan history</caption>' +
          '<thead><tr><th scope="col">Book</th><th scope="col">Issued</th><th scope="col">Due</th><th scope="col">Status</th></tr></thead><tbody>' +
          history.map(function (i) {
            var badge = i.status === "returned" ? '<span class="badge">Returned</span>' : (i.due_date < today ? '<span class="badge badge-pink">Overdue</span>' : '<span class="badge badge-blue">Active</span>');
            return "<tr><td data-label=\"Book\">" + LibDB.escape(bookTitle(i.book_id)) + '</td><td data-label="Issued">' + LibDB.fmtDate(i.issue_date) + '</td><td data-label="Due">' + LibDB.fmtDate(i.due_date) + '</td><td data-label="Status">' + badge + "</td></tr>";
          }).join("") + "</tbody></table></div>"
        : '<div class="empty"><p>You have not borrowed any books yet.</p></div>');
  }

  function fines() {
    var list = db.fines.filter(function (f) { return f.member_id === me.id; }).sort(function (a, b) { return b.id - a.id; });
    root.innerHTML =
      '<header class="page-head"><h1>My fines</h1></header>' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Your fines</caption>' +
          '<thead><tr><th scope="col">Reason</th><th scope="col">Amount</th><th scope="col">Status</th></tr></thead><tbody>' +
          list.map(function (f) {
            return '<tr><td data-label="Reason">' + LibDB.escape(f.reason) + '</td><td data-label="Amount">' + LibDB.money(f.amount) + '</td><td data-label="Status">' +
              (f.status === "paid" ? '<span class="badge">Paid</span>' : '<span class="badge badge-pink">Unpaid</span>') + "</td></tr>";
          }).join("") + "</tbody></table></div>"
        : '<div class="empty"><p>You have no fines. Thank you for returning books on time.</p></div>');
  }

  function profile() {
    root.innerHTML =
      '<header class="page-head"><h1>My profile</h1></header>' +
      '<form class="card form-card" id="profile-form" novalidate><div class="form-grid">' +
      '<div class="field"><label for="full_name">Full name</label><input id="full_name" value="' + LibDB.escape(me.full_name) + '" disabled></div>' +
      '<div class="field"><label for="email">Email</label><input id="email" value="' + LibDB.escape(me.email) + '" disabled></div>' +
      '<div class="field"><label for="phone">Phone</label><input id="phone" value="' + LibDB.escape(me.phone) + '"><p class="field-error" id="phone-error" hidden></p></div>' +
      '<div class="field field-wide"><label for="address">Address</label><input id="address" value="' + LibDB.escape(me.address) + '"></div>' +
      '</div><p class="hint">Name and email can only be changed by the librarian.</p>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Save details</button></div></form>';
    document.getElementById("profile-form").addEventListener("submit", function (e) {
      e.preventDefault();
      LibUI.clearErrors(e.target);
      var phone = document.getElementById("phone").value.trim();
      if (phone.length > 30) { LibUI.setError("phone-error", "Phone number is too long."); return; }
      LibDB.update(function (d) {
        var m = d.members.find(function (x) { return x.id === me.id; });
        m.phone = phone;
        m.address = document.getElementById("address").value.trim();
      });
      LibUI.flash("Your contact details were updated.", "success");
      location.reload();
    });
  }

  var views = { dashboard: dashboard, catalogue: catalogue, loans: loans, fines: fines, profile: profile };
  (views[page] || dashboard)();
})();