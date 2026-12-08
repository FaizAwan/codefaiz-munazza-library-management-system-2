/* Data layer: all tables live in localStorage under one key. */
(function (global) {
  "use strict";

  var KEY = "riverside_library_v1";

  var CATEGORIES = ["Fiction", "Non-fiction", "Science", "History", "Children", "Reference", "Technology", "Other"];

  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function addDays(days) {
    var d = new Date(); d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
  function uid(list) { return list.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1; }

  function seed() {
    var members = [
      { id: 1, userId: 2, full_name: "Ada Lovelace", email: "ada@library.test", phone: "0700 000 000", address: "12 Riverside Road", status: "active", start_date: addDays(-60) },
      { id: 2, userId: 3, full_name: "Alan Turing", email: "alan@library.test", phone: "0700 000 111", address: "4 Mill Lane", status: "active", start_date: addDays(-40) }
    ];
    var books = [
      { id: 1, isbn: "9780141439518", title: "Pride and Prejudice", author: "Jane Austen", publisher: "Penguin", category: "Fiction", publication_year: 1813, total_copies: 3, available_copies: 2, shelf_location: "F-01", added_date: addDays(-100) },
      { id: 2, isbn: "9780262033848", title: "Introduction to Algorithms", author: "Cormen et al.", publisher: "MIT Press", category: "Science", publication_year: 2009, total_copies: 2, available_copies: 2, shelf_location: "S-12", added_date: addDays(-100) },
      { id: 3, isbn: "9780140449136", title: "The Odyssey", author: "Homer", publisher: "Penguin", category: "History", publication_year: 1996, total_copies: 2, available_copies: 2, shelf_location: "H-04", added_date: addDays(-100) }
    ];
    var issues = [
      { id: 1, book_id: 1, member_id: 1, issue_date: addDays(-20), due_date: addDays(-6), status: "issued" },
      { id: 2, book_id: 2, member_id: 2, issue_date: addDays(-30), due_date: addDays(-20), status: "returned" }
    ];
    var returns = [
      { id: 1, issue_id: 2, return_date: addDays(-17), days_late: 3, fine_amount: 1.5 }
    ];
    var fines = [
      { id: 1, member_id: 2, return_id: 1, amount: 1.5, reason: "Late return: 3 day(s)", status: "unpaid", created_date: addDays(-17), paid_date: null }
    ];
    var users = [
      { id: 1, username: "librarian", email: "librarian@library.test", password: "Librarian123!", role: "librarian" },
      { id: 2, username: "ada", email: "ada@library.test", password: "Member123!", role: "member", memberId: 1 },
      { id: 3, username: "alan", email: "alan@library.test", password: "Member123!", role: "member", memberId: 2 }
    ];
    return {
      users: users, members: members, books: books, issues: issues, returns: returns, fines: fines,
      settings: { loan_days: 14, max_loans: 5, daily_rate: 0.5, fine_cap: null },
      attempts: []
    };
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) { var s = seed(); save(s); return s; }
    try { return JSON.parse(raw); } catch (e) { var s2 = seed(); save(s2); return s2; }
  }

  function save(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked */ }
  }

  function update(fn) { var d = load(); var out = fn(d); save(d); return out; }

  function reset() { save(seed()); }

  global.LibDB = {
    CATEGORIES: CATEGORIES,
    load: load,
    save: save,
    update: update,
    reset: reset,
    uid: uid,
    today: todayISO,
    addDays: addDays,
    money: function (n) { return Number(n || 0).toFixed(2); },
    fmtDate: function (iso) {
      if (!iso) return "—";
      var d = new Date(iso + "T00:00:00");
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    },
    escape: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    lateDays: function (dueISO, returnISO) {
      var a = new Date(dueISO + "T00:00:00"), b = new Date(returnISO + "T00:00:00");
      return Math.max(Math.round((b - a) / 86400000), 0);
    },
    calcFine: function (dueISO, returnISO, settings) {
      var days = this.lateDays(dueISO, returnISO);
      var amount = Math.round(days * settings.daily_rate * 100) / 100;
      if (settings.fine_cap != null && amount > settings.fine_cap) amount = settings.fine_cap;
      return { days: days, amount: amount };
    }
  };
})(window);