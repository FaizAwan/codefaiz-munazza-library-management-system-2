(function () {
  "use strict";

  // Mobile sidebar toggle
  var toggle = document.querySelector("[data-menu-toggle]");
  var sidebar = document.getElementById("sidebar");
  if (toggle && sidebar) {
    toggle.addEventListener("click", function () {
      var open = sidebar.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  // Highlight the current page link
  var here = window.location.pathname;
  document.querySelectorAll(".sidebar a").forEach(function (link) {
    if (link.getAttribute("href") === here) {
      link.setAttribute("aria-current", "page");
    }
  });

  // Confirm dangerous actions
  document.querySelectorAll("form[data-confirm]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      if (!window.confirm(form.getAttribute("data-confirm"))) {
        event.preventDefault();
      }
    });
  });

  // Print button
  document.querySelectorAll("[data-print]").forEach(function (btn) {
    btn.addEventListener("click", function () { window.print(); });
  });

  // Simple loading state on form submit
  document.querySelectorAll("form").forEach(function (form) {
    form.addEventListener("submit", function () {
      var submit = form.querySelector("button[type='submit']");
      if (submit && !submit.disabled) {
        submit.dataset.label = submit.textContent;
        submit.textContent = "Please wait…";
        submit.disabled = true;
        setTimeout(function () {
          submit.disabled = false;
          submit.textContent = submit.dataset.label;
        }, 4000);
      }
    });
  });
})();