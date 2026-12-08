/* Shared layout, flash messages, and modal confirmation. */
(function (global) {
  "use strict";

  var E = function (s) { return global.LibDB.escape(s); };

  function librarianLinks() {
    return [
      ["dashboard.html", "Dashboard"],
      ["books.html", "Books"],
      ["members.html", "Members"],
      ["loans.html", "Loans"],
      ["returns.html", "Returns"],
      ["fines.html", "Fines"],
      ["reports.html", "Reports"]
    ];
  }

  function memberLinks() {
    return [
      ["dashboard.html", "My dashboard"],
      ["catalogue.html", "Catalogue"],
      ["loans.html", "My loans"],
      ["fines.html", "My fines"],
      ["profile.html", "My profile"]
    ];
  }

  /* Injects topbar + sidebar into <body>. Call after requireRole. */
  function mountLayout(user, pageKey) {
    var base = global.LibAuth.relativeRoot();
    var isMemberPage = global.location.pathname.indexOf("/pages/member/") !== -1;
    var links = user.role === "librarian" ? librarianLinks() : memberLinks();
    var prefix = user.role === "librarian" ? base + "pages/" : base + "pages/member/";
    var navHtml = links.map(function (l) {
      var current = l[0] === pageKey ? ' aria-current="page"' : "";
      return '<li><a href="' + prefix + l[0] + '"' + current + ">" + E(l[1]) + "</a></li>";
    }).join("");

    var top = document.createElement("header");
    top.className = "topbar";
    top.innerHTML =
      '<button class="menu-toggle" aria-expanded="false" aria-controls="sidebar" data-menu-toggle>' +
      '<span class="sr-only">Open menu</span>' +
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>' +
      "</button><span class=\"brand\">Riverside Library</span>";

    var nav = document.createElement("nav");
    nav.id = "sidebar";
    nav.className = "sidebar";
    nav.setAttribute("aria-label", "Main");
    nav.innerHTML =
      '<div class="brand brand-desktop">Riverside Library</div>' +
      "<ul>" + navHtml + "</ul>" +
      '<p class="hint">Signed in as <strong>' + E(user.username) + "</strong></p>" +
      '<button class="btn btn-ghost btn-block" type="button" data-logout>Sign out</button>';

    document.body.classList.add("has-sidebar");
    document.body.insertBefore(nav, document.body.firstChild);
    document.body.insertBefore(top, document.body.firstChild);

    top.querySelector("[data-menu-toggle]").addEventListener("click", function (e) {
      var open = nav.classList.toggle("open");
      e.currentTarget.setAttribute("aria-expanded", String(open));
    });
    nav.querySelector("[data-logout]").addEventListener("click", function () { global.LibAuth.logout(); });

    var main = document.querySelector("main");
    if (main) main.classList.add("app-main");
    void isMemberPage;
  }

  var stack;
  function flash(message, type) {
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "flash-stack";
      stack.setAttribute("role", "status");
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    var el = document.createElement("div");
    el.className = "flash flash-" + (type || "success");
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(function () { el.remove(); }, 4500);
  }

  /* Promise-based confirm modal. */
  function confirmDialog(message, confirmLabel) {
    return new Promise(function (resolve) {
      var backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      backdrop.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
        '<h2 id="modal-title">Please confirm</h2><p>' + E(message) + "</p>" +
        '<div class="modal-actions">' +
        '<button type="button" class="btn btn-ghost" data-cancel>Cancel</button>' +
        '<button type="button" class="btn btn-danger" data-ok>' + E(confirmLabel || "Delete") + "</button>" +
        "</div></div>";
      document.body.appendChild(backdrop);
      var ok = backdrop.querySelector("[data-ok]");
      ok.focus();
      function close(result) { backdrop.remove(); resolve(result); }
      backdrop.querySelector("[data-cancel]").addEventListener("click", function () { close(false); });
      ok.addEventListener("click", function () { close(true); });
      backdrop.addEventListener("keydown", function (e) { if (e.key === "Escape") close(false); });
    });
  }

  function setError(id, msg) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg || "";
    el.hidden = !msg;
  }

  function clearErrors(root) {
    (root || document).querySelectorAll(".field-error").forEach(function (el) { el.textContent = ""; el.hidden = true; });
  }

  global.LibUI = {
    mountLayout: mountLayout,
    flash: flash,
    confirmDialog: confirmDialog,
    setError: setError,
    clearErrors: clearErrors
  };
})(window);