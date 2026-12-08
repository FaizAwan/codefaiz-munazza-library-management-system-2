/* Login page controller. */
(function () {
  "use strict";

  var form = document.getElementById("login-form");
  var alertBox = document.getElementById("form-alert");
  var btn = document.getElementById("login-btn");

  // Already signed in? Go to the right home page.
  var existing = window.LibAuth.currentUser();
  if (existing) {
    window.location.replace(window.LibAuth.homeFor(existing.role));
    return;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    LibUI.clearErrors(form);
    alertBox.hidden = true;

    var identifier = form.identifier.value.trim();
    var password = form.password.value;
    var ok = true;
    if (!identifier) { LibUI.setError("identifier-error", "Enter your email or username."); ok = false; }
    if (!password) { LibUI.setError("password-error", "Enter your password."); ok = false; }
    if (!ok) return;

    btn.classList.add("is-loading");
    btn.disabled = true;
    btn.textContent = "Signing in…";

    setTimeout(function () {
      var result = window.LibAuth.login(identifier, password);
      if (!result.ok) {
        alertBox.textContent = result.error;
        alertBox.hidden = false;
        btn.classList.remove("is-loading");
        btn.disabled = false;
        btn.textContent = "Sign in";
        return;
      }
      window.location.href = window.LibAuth.homeFor(result.user.role);
    }, 250);
  });
})();