/* Librarian dashboard. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "dashboard.html");

  var db = LibDB.load();
  var today = LibDB.today();
  var monthStart = today.slice(0, 7) + "-01";

  var totalCopies = db.books.reduce(function (s, b) { return s + b.total_copies; }, 0);
  var available = db.books.reduce(function (s, b) { return s + b.available_copies; }, 0);
  var activeLoans = db.issues.filter(function (i) { return i.status === "issued"; });
  var overdue = activeLoans.filter(function (i) { return i.due_date < today; });
  var unpaid = db.fines.filter(function (f) { return f.status === "unpaid"; })
    .reduce(function (s, f) { return s + f.amount; }, 0);
  var collected = db.fines.filter(function (f) { return f.status === "paid" && f.paid_date >= monthStart; })
    .reduce(function (s, f) { return s + f.amount; }, 0);

  var stats = [
    ["Total books", db.books.length],
    ["Total copies", totalCopies],
    ["Copies on loan", totalCopies - available],
    ["Available copies", available],
    ["Active members", db.members.filter(function (m) { return m.status === "active"; }).length],
    ["Active loans", activeLoans.length],
    ["Overdue loans", overdue.length, true],
    ["Unpaid fines", LibDB.money(unpaid), true],
    ["Collected this month", LibDB.money(collected)]
  ];

  document.getElementById("stats").innerHTML = stats.map(function (s) {
    return '<article class="stat' + (s[2] ? " stat-pink" : "") + '"><span>' + s[0] + "</span><strong>" + s[1] + "</strong></article>";
  }).join("");

  var overdueList = document.getElementById("overdue-list");
  overdueList.innerHTML = overdue.length ? overdue.slice(0, 8).map(function (i) {
    var b = db.books.find(function (x) { return x.id === i.book_id; });
    var m = db.members.find(function (x) { return x.id === i.member_id; });
    return "<li><strong>" + LibDB.escape(b && b.title) + "</strong> · " + LibDB.escape(m && m.full_name) + " · due " + LibDB.fmtDate(i.due_date) + "</li>";
  }).join("") : '<li class="muted">No overdue loans. Well done.</li>';

  var recent = db.issues.slice().sort(function (a, b) { return b.id - a.id; }).slice(0, 6);
  document.getElementById("recent-list").innerHTML = recent.length ? recent.map(function (i) {
    var b = db.books.find(function (x) { return x.id === i.book_id; });
    var m = db.members.find(function (x) { return x.id === i.member_id; });
    return "<li>" + LibDB.escape(m && m.full_name) + " borrowed “" + LibDB.escape(b && b.title) + "” on " + LibDB.fmtDate(i.issue_date) + "</li>";
  }).join("") : '<li class="muted">No activity yet.</li>';
})();