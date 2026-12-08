/* Session handling and role guards. */
(function (global) {
  "use strict";

  var SESSION_KEY = "riverside_session";
  var ATTEMPTS_WINDOW = 15 * 60 * 1000;
  var MAX_ATTEMPTS = 5;

  function getSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
  }

  function setSession(user) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id, username: user.username, role: user.role, memberId: user.memberId || null }));
  }

  function clearSession() { sessionStorage.removeItem(SESSION_KEY); }

  function homeFor(role) {
    return role === "librarian" ? "./pages/dashboard.html" : "./pages/member/dashboard.html";
  }

  function tooManyAttempts(identifier) {
    var db = global.LibDB.load();
    var cutoff = Date.now() - ATTEMPTS_WINDOW;
    db.attempts = (db.attempts || []).filter(function (a) { return a.at >= cutoff; });
    var count = db.attempts.filter(function (a) { return a.identifier === identifier; }).length;
    global.LibDB.save(db);
    return count >= MAX_ATTEMPTS;
  }

  function recordFailure(identifier) {
    global.LibDB.update(function (db) {
      db.attempts = (db.attempts || []).concat([{ identifier: identifier, at: Date.now() }]);
    });
  }

  function clearAttempts(identifier) {
    global.LibDB.update(function (db) {
      db.attempts = (db.attempts || []).filter(function (a) { return a.identifier !== identifier; });
    });
  }

  function login(identifier, password) {
    identifier = String(identifier || "").trim().toLowerCase();
    if (tooManyAttempts(identifier)) {
      return { ok: false, error: "Too many failed attempts. Try again in 15 minutes." };
    }
    var db = global.LibDB.load();
    var user = db.users.find(function (u) {
      return u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier;
    });
    if (!user || user.password !== password) {
      recordFailure(identifier);
      return { ok: false, error: "Incorrect email/username or password." };
    }
    clearAttempts(identifier);
    setSession(user);
    return { ok: true, user: user };
  }

  function currentUser() { return getSession(); }

  /* Call at the top of every protected page. role = "librarian" | "member" */
  function requireRole(role) {
    var s = getSession();
    if (!s) { global.location.replace(relativeRoot() + "login.html"); return null; }
    if (role && s.role !== role) {
      global.location.replace(homeFor(s.role));
      return null;
    }
    return s;
  }

  function relativeRoot() {
    return global.location.pathname.indexOf("/pages/") !== -1 ? "../" : (global.location.pathname.indexOf("/pages/member/") !== -1 ? "../../" : "./");
  }

  function logout() {
    clearSession();
    global.location.href = relativeRoot() + "login.html";
  }

  global.LibAuth = {
    login: login,
    logout: logout,
    currentUser: currentUser,
    requireRole: requireRole,
    homeFor: homeFor,
    relativeRoot: relativeRoot
  };
})(window);