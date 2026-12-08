/* Login page controller. Binds after the DOM is ready and guards every lookup. */
(function () {
  "use strict";

  function init() {
    var form = document.getElementById("login-form");
    var alertBox = document.getElementById("form-alert");
    var btn = document.getElementById("login-btn");

    if (!form || !alertBox || !btn) {
      console.error("Login page is missing the form, alert box or button.");
      return;
    }
    if (!window.LibAuth || !window.LibDB) {
      alertBox.textContent = "The login scripts did not load. Please refresh the page.";
      alertBox.hidden = false;
      return;
    }

    // Already signed in? Go straight to the right home page.
    var existing = window.LibAuth.currentUser();
    if (existing) {
      window.location.replace(window.LibAuth.homeFor(existing.role));
      return;
    }

    function setBusy(busy) {
      btn.disabled = busy;
      btn.classList.toggle("is-loading", busy);
      btn.textContent = busy ? "Signing in…" : "Sign in";
    }

    function showError(message) {
      alertBox.textContent = message;
      alertBox.hidden = false;
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      window.LibUI.clearErrors(form);
      alertBox.hidden = true;

      var identifier = form.identifier.value.trim();
      var password = form.password.value;
      var ok = true;
      if (!identifier) { window.LibUI.setError("identifier-error", "Enter your email or username."); ok = false; }
      if (!password) { window.LibUI.setError("password-error", "Enter your password."); ok = false; }
      if (!ok) return;

      setBusy(true);

      // Small delay gives visual feedback; the check itself is synchronous.
      setTimeout(function () {
        var result;
        try {
          result = window.LibAuth.login(identifier, password);
        } catch (err) {
          console.error(err);
          showError("Something went wrong while signing in. Please try again.");
          setBusy(false);
          return;
        }
        if (!result || !result.ok) {
          showError(result ? result.error : "Sign in failed. Please try again.");
          setBusy(false);
          return;
        }
        window.location.href = window.LibAuth.homeFor(result.user.role);
      }, 250);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();