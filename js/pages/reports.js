/* Printable report with date range. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "reports.html");

  var root = document.getElementById("page");
  var params = new URLSearchParams(location.search);
  var today = LibDB.today();
  var start = params.get("start") || today.slice(0, 7) + "-01";
  var end = params.get("end") || today;
  var db = LibDB.load();
  var lib = "Riverside Community Library";

  var issued = db.issues.filter(function (i) { return i.issue_date >= start && i.issue_date <= end; });
  var returned = db.returns.filter(function (r) { return r.return_date >= start && r.return_date <= end; });
  var overdue = db.issues.filter(function (i) { return i.status === "issued" && i.due_date < today; });
  var collected = db.fines.filter(function (f) { return f.status === "paid" && f.paid_date >= start && f.paid_date <= end; })
    .reduce(function (s, f) { return s + f.amount; }, 0);
  var outstanding = db.fines.filter(function (f) { return f.status === "unpaid"; }).reduce(function (s, f) { return s + f.amount; }, 0);

  function bookTitle(id) { var b = db.books.find(function (x) { return x.id === id; }); return b ? b.title : "—"; }
  function memName(id) { var m = db.members.find(function (x) { return x.id === id; }); return m ? m.full_name : "—"; }

  root.innerHTML =
    '<header class="page-head no-print"><h1>Library report</h1><button class="btn btn-primary" type="button" id="print-btn">Print report</button></header>' +
    '<form class="toolbar no-print" id="range"><div class="field"><label for="start">From</label><input id="start" type="date" value="' + start + '"></div>' +
    '<div class="field"><label for="end">To</label><input id="end" type="date" value="' + end + '"></div>' +
    '<button class="btn btn-ghost" type="submit">Update</button></form>' +
    '<article class="card report" aria-labelledby="report-title">' +
    '<header class="report-head"><h2 id="report-title">' + lib + '</h2>' +
    '<p>Report period: ' + LibDB.fmtDate(start) + ' to ' + LibDB.fmtDate(end) + '</p>' +
    '<p>Generated: ' + new Date().toLocaleString("en-GB") + '</p></header>' +
    '<section><h3>Book inventory</h3><table class="data-table"><thead><tr><th scope="col">Title</th><th scope="col">Total</th><th scope="col">Available</th></tr></thead><tbody>' +
    db.books.map(function (b) { return "<tr><td>" + LibDB.escape(b.title) + "</td><td>" + b.total_copies + "</td><td>" + b.available_copies + "</td></tr>"; }).join("") +
    '</tbody></table></section>' +
    '<section><h3>Loans issued (' + issued.length + ')</h3><ul class="plain-list">' +
    (issued.length ? issued.map(function (i) { return "<li>" + LibDB.fmtDate(i.issue_date) + " · " + LibDB.escape(bookTitle(i.book_id)) + " · " + LibDB.escape(memName(i.member_id)) + "</li>"; }).join("") : "<li>None in this period.</li>") +
    '</ul></section>' +
    '<section><h3>Returns (' + returned.length + ')</h3><ul class="plain-list">' +
    (returned.length ? returned.map(function (r) { var i = db.issues.find(function (x) { return x.id === r.issue_id; }); return "<li>" + LibDB.fmtDate(r.return_date) + " · " + LibDB.escape(bookTitle(i.book_id)) + " · " + r.days_late + " day(s) late</li>"; }).join("") : "<li>None in this period.</li>") +
    '</ul></section>' +
    '<section><h3>Overdue items (' + overdue.length + ')</h3><ul class="plain-list">' +
    (overdue.length ? overdue.map(function (o) { return "<li>" + LibDB.escape(bookTitle(o.book_id)) + " · " + LibDB.escape(memName(o.member_id)) + " · due " + LibDB.fmtDate(o.due_date) + "</li>"; }).join("") : "<li>No overdue items.</li>") +
    '</ul></section>' +
    '<section><h3>Fines summary</h3><p>Collected in period: ' + LibDB.money(collected) + '</p><p>Outstanding: ' + LibDB.money(outstanding) + '</p></section>' +
    '</article>';

  document.getElementById("print-btn").addEventListener("click", function () { window.print(); });
  document.getElementById("range").addEventListener("submit", function (e) {
    e.preventDefault();
    location.search = new URLSearchParams({ start: e.target.start.value, end: e.target.end.value }).toString();
  });
})();