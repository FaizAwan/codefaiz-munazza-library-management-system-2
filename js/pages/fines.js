/* Fines: list, add manual fine, mark paid, delete. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "fines.html");

  var root = document.getElementById("page");
  var params = new URLSearchParams(location.search);
  var mode = params.get("mode") || "list";

  function renderList() {
    var db = LibDB.load();
    var status = params.get("status") || "";
    var list = db.fines.filter(function (f) { return !status || f.status === status; })
      .sort(function (a, b) { return b.id - a.id; });
    var rows = list.map(function (f) {
      var m = db.members.find(function (x) { return x.id === f.member_id; });
      var actions = "";
      if (f.status === "unpaid") {
        actions += '<button class="btn btn-small btn-primary" type="button" data-pay="' + f.id + '">Pay fine</button> ';
        if (!f.return_id) actions += '<button class="btn btn-small btn-danger" type="button" data-delete="' + f.id + '">Delete</button>';
      }
      return '<tr><td data-label="Member">' + LibDB.escape(m ? m.full_name : "—") + '</td>' +
        '<td data-label="Reason">' + LibDB.escape(f.reason) + '</td>' +
        '<td data-label="Amount">' + LibDB.money(f.amount) + '</td>' +
        '<td data-label="Status">' + (f.status === "paid"
          ? '<span class="badge">Paid ' + LibDB.fmtDate(f.paid_date) + '</span>'
          : '<span class="badge badge-pink">Unpaid</span>') + '</td>' +
        '<td class="row-actions">' + actions + '</td></tr>';
    }).join("");

    root.innerHTML =
      '<header class="page-head"><h1>Fines</h1><a class="btn btn-primary" href="fines.html?mode=add">Add a fine</a></header>' +
      '<form class="toolbar" id="filters" role="search"><div class="field"><label for="status">Status</label><select id="status" name="status"><option value="">All</option>' +
      '<option value="unpaid"' + (status === "unpaid" ? " selected" : "") + '>Unpaid</option>' +
      '<option value="paid"' + (status === "paid" ? " selected" : "") + '>Paid</option></select></div>' +
      '<button class="btn btn-ghost" type="submit">Apply</button></form>' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Member fines</caption>' +
          '<thead><tr><th scope="col">Member</th><th scope="col">Reason</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>' +
          "<tbody>" + rows + "</tbody></table></div>"
        : '<div class="empty"><p>No fines recorded.</p></div>');

    document.getElementById("filters").addEventListener("submit", function (e) {
      e.preventDefault();
      location.search = new URLSearchParams({ status: e.target.status.value }).toString();
    });

    root.querySelectorAll("[data-pay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-pay"), 10);
        LibDB.update(function (d) {
          var f = d.fines.find(function (x) { return x.id === id; });
          if (f && f.status === "unpaid") { f.status = "paid"; f.paid_date = LibDB.today(); }
        });
        LibUI.flash("Fine marked as paid.", "success");
        renderList();
      });
    });

    root.querySelectorAll("[data-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-delete"), 10);
        LibUI.confirmDialog("Delete this fine?").then(function (yes) {
          if (!yes) return;
          LibDB.update(function (d) { d.fines = d.fines.filter(function (x) { return x.id !== id; }); });
          LibUI.flash("Fine deleted.", "success");
          renderList();
        });
      });
    });
  }

  function renderAdd() {
    var db = LibDB.load();
    root.innerHTML =
      '<header class="page-head"><h1>Add a manual fine</h1></header>' +
      '<form class="card form-card" id="fine-form" novalidate><div class="form-grid">' +
      '<div class="field"><label for="member_id">Member</label><select id="member_id" required><option value="">Choose a member</option>' +
      db.members.map(function (m) { return '<option value="' + m.id + '">' + LibDB.escape(m.full_name) + "</option>"; }).join("") +
      '</select><p class="field-error" id="member_id-error" hidden></p></div>' +
      '<div class="field"><label for="amount">Amount</label><input id="amount" inputmode="decimal" required><p class="field-error" id="amount-error" hidden></p></div>' +
      '<div class="field field-wide"><label for="reason">Reason</label><input id="reason" required placeholder="For example, lost book"><p class="field-error" id="reason-error" hidden></p></div>' +
      '</div><div class="form-actions"><a class="btn btn-ghost" href="fines.html">Cancel</a><button class="btn btn-primary" type="submit">Add fine</button></div></form>';

    document.getElementById("fine-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var form = e.target;
      LibUI.clearErrors(form);
      var mid = parseInt(form.member_id.value, 10);
      var amount = Math.round(parseFloat(form.amount.value) * 100) / 100;
      var reason = form.reason.value.trim();
      var errors = {};
      if (!mid) errors.member_id = "Choose a member.";
      if (isNaN(amount) || amount <= 0) errors.amount = "Enter an amount greater than zero.";
      if (!reason) errors.reason = "A reason is required (for example, lost or damaged book).";
      if (Object.keys(errors).length) { Object.keys(errors).forEach(function (k) { LibUI.setError(k + "-error", errors[k]); }); return; }
      LibDB.update(function (d) {
        d.fines.push({ id: LibDB.uid(d.fines), member_id: mid, return_id: null, amount: amount, reason: reason,
          status: "unpaid", created_date: LibDB.today(), paid_date: null });
      });
      LibUI.flash("Manual fine added.", "success");
      location.href = "fines.html";
    });
  }

  if (mode === "add") renderAdd(); else renderList();
})();