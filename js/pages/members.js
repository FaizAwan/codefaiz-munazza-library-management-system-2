/* Members: list, add (creates login), edit, delete. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "members.html");

  var root = document.getElementById("page");
  var params = new URLSearchParams(location.search);
  var mode = params.get("mode") || "list";
  var editId = parseInt(params.get("id"), 10) || null;
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  function renderList() {
    var db = LibDB.load();
    var q = (params.get("q") || "").toLowerCase();
    var status = params.get("status") || "";
    var list = db.members.filter(function (m) {
      var hay = (m.full_name + " " + m.email + " " + m.phone).toLowerCase();
      if (q && hay.indexOf(q) === -1) return false;
      if (status && m.status !== status) return false;
      return true;
    }).sort(function (a, b) { return a.full_name.localeCompare(b.full_name); });

    var rows = list.map(function (m) {
      return '<tr>' +
        '<td data-label="Name">' + LibDB.escape(m.full_name) + '</td>' +
        '<td data-label="Email">' + LibDB.escape(m.email) + '</td>' +
        '<td data-label="Phone">' + LibDB.escape(m.phone || "—") + '</td>' +
        '<td data-label="Status">' + (m.status === "active" ? '<span class="badge badge-blue">Active</span>' : '<span class="badge badge-pink">Suspended</span>') + '</td>' +
        '<td class="row-actions"><a class="btn btn-small" href="members.html?mode=edit&id=' + m.id + '">Edit</a>' +
        '<button class="btn btn-small btn-danger" type="button" data-delete="' + m.id + '">Delete</button></td></tr>';
    }).join("");

    root.innerHTML =
      '<header class="page-head"><h1>Members</h1><a class="btn btn-primary" href="members.html?mode=add">Add a member</a></header>' +
      '<form class="toolbar" id="filters" role="search">' +
      '<div class="field"><label for="q">Search</label><input id="q" name="q" type="search" value="' + LibDB.escape(params.get("q") || "") + '" placeholder="Name, email or phone"></div>' +
      '<div class="field"><label for="status">Status</label><select id="status" name="status"><option value="">All</option>' +
      '<option value="active"' + (status === "active" ? " selected" : "") + '>Active</option>' +
      '<option value="suspended"' + (status === "suspended" ? " selected" : "") + '>Suspended</option></select></div>' +
      '<button class="btn btn-ghost" type="submit">Apply</button></form>' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Library members</caption>' +
          '<thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Phone</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>' +
          "<tbody>" + rows + "</tbody></table></div>"
        : '<div class="empty"><p>No members found. Add your first member to get started.</p></div>');

    document.getElementById("filters").addEventListener("submit", function (e) {
      e.preventDefault();
      location.search = new URLSearchParams({ q: e.target.q.value.trim(), status: e.target.status.value }).toString();
    });

    root.querySelectorAll("[data-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-delete"), 10);
        var m = LibDB.load().members.find(function (x) { return x.id === id; });
        LibUI.confirmDialog("Delete " + m.full_name + "?").then(function (yes) {
          if (!yes) return;
          var d0 = LibDB.load();
          if (d0.issues.some(function (i) { return i.member_id === id && i.status === "issued"; })) {
            LibUI.flash("Cannot delete: this member has active loans.", "error"); return;
          }
          if (d0.fines.some(function (f) { return f.member_id === id && f.status === "unpaid"; })) {
            LibUI.flash("Cannot delete: this member has unpaid fines.", "error"); return;
          }
          LibDB.update(function (d) {
            var mem = d.members.find(function (x) { return x.id === id; });
            d.members = d.members.filter(function (x) { return x.id !== id; });
            if (mem) d.users = d.users.filter(function (u) { return u.id !== mem.userId; });
          });
          LibUI.flash("Member deleted.", "success");
          renderList();
        });
      });
    });
  }

  function renderForm(member) {
    var v = member || { full_name: "", email: "", phone: "", address: "", status: "active" };
    root.innerHTML =
      '<header class="page-head"><h1>' + (member ? "Edit member" : "Add a member") + '</h1></header>' +
      '<form class="card form-card" id="member-form" novalidate><div class="form-grid">' +
      input("full_name", "Full name", v.full_name, "text", true) +
      input("email", "Email", v.email, "email", true) +
      input("phone", "Phone", v.phone, "tel", false) +
      '<div class="field"><label for="status">Status</label><select id="status" name="status">' +
      '<option value="active"' + (v.status === "active" ? " selected" : "") + '>Active</option>' +
      '<option value="suspended"' + (v.status === "suspended" ? " selected" : "") + '>Suspended</option></select></div>' +
      input("address", "Address", v.address, "text", false, true) +
      (member ? "" : input("password", "Temporary password", "", "password", true, true)) +
      '</div><div class="form-actions"><a class="btn btn-ghost" href="members.html">Cancel</a>' +
      '<button class="btn btn-primary" type="submit">Save member</button></div></form>';

    var form = document.getElementById("member-form");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      LibUI.clearErrors(form);
      var errors = {};
      var email = form.email.value.trim().toLowerCase();
      var db = LibDB.load();
      if (!form.full_name.value.trim()) errors.full_name = "Full name is required.";
      if (!EMAIL.test(email)) errors.email = "Enter a valid email address.";
      else if (db.members.some(function (m) { return m.email === email && (!member || m.id !== member.id); })) errors.email = "A member with this email already exists.";
      if (!member && form.password.value.length < 8) errors.password = "Temporary password must be at least 8 characters.";
      if (Object.keys(errors).length) {
        Object.keys(errors).forEach(function (k) { LibUI.setError(k + "-error", errors[k]); });
        return;
      }
      LibDB.update(function (d) {
        if (member) {
          var m = d.members.find(function (x) { return x.id === member.id; });
          Object.assign(m, { full_name: form.full_name.value.trim(), email: email, phone: form.phone.value.trim(), address: form.address.value.trim(), status: form.status.value });
          var u = d.users.find(function (x) { return x.id === m.userId; });
          if (u) u.email = email;
        } else {
          var username = email.split("@")[0], base = username, n = 1;
          while (d.users.some(function (x) { return x.username === username; })) { n++; username = base + n; }
          var uid = LibDB.uid(d.users);
          d.users.push({ id: uid, username: username, email: email, password: form.password.value, role: "member" });
          var mid = LibDB.uid(d.members);
          d.members.push({ id: mid, userId: uid, full_name: form.full_name.value.trim(), email: email, phone: form.phone.value.trim(), address: form.address.value.trim(), status: form.status.value, start_date: LibDB.today() });
          LibUI.flash("Member added. Login username: " + username, "success");
        }
      });
      if (member) LibUI.flash("Member updated.", "success");
      location.href = "members.html";
    });
  }

  function input(name, label, value, type, required, wide) {
    return '<div class="field' + (wide ? " field-wide" : "") + '"><label for="' + name + '">' + label + '</label>' +
      '<input id="' + name + '" name="' + name + '" type="' + type + '"' + (required ? " required" : "") +
      ' value="' + LibDB.escape(value) + '" autocomplete="off"><p class="field-error" id="' + name + '-error" hidden></p></div>';
  }

  if (mode === "add") renderForm(null);
  else if (mode === "edit") {
    var m = LibDB.load().members.find(function (x) { return x.id === editId; });
    if (!m) { LibUI.flash("Member not found.", "error"); location.href = "members.html"; }
    else renderForm(m);
  } else renderList();
})();