/* Books: list, search, add, edit, delete. */
(function () {
  "use strict";
  var user = LibAuth.requireRole("librarian");
  if (!user) return;
  LibUI.mountLayout(user, "books.html");

  var root = document.getElementById("page");
  var params = new URLSearchParams(location.search);
  var mode = params.get("mode") || "list";
  var editId = parseInt(params.get("id"), 10) || null;

  function onLoan(b) { return b.total_copies - b.available_copies; }

  function renderList() {
    var db = LibDB.load();
    var q = (params.get("q") || "").toLowerCase();
    var cat = params.get("category") || "";
    var av = params.get("availability") || "";
    var books = db.books.filter(function (b) {
      var hay = (b.title + " " + b.author + " " + b.isbn + " " + b.category).toLowerCase();
      if (q && hay.indexOf(q) === -1) return false;
      if (cat && b.category !== cat) return false;
      if (av === "available" && b.available_copies < 1) return false;
      if (av === "out" && b.available_copies > 0) return false;
      return true;
    }).sort(function (a, b) { return a.title.localeCompare(b.title); });

    var rows = books.map(function (b) {
      return '<tr>' +
        '<td data-label="Title">' + LibDB.escape(b.title) + '</td>' +
        '<td data-label="Author">' + LibDB.escape(b.author) + '</td>' +
        '<td data-label="ISBN">' + LibDB.escape(b.isbn) + '</td>' +
        '<td data-label="Category">' + LibDB.escape(b.category) + '</td>' +
        '<td data-label="Available">' + (b.available_copies > 0
          ? '<span class="badge badge-blue">' + b.available_copies + " of " + b.total_copies + "</span>"
          : '<span class="badge badge-pink">Out</span>') + '</td>' +
        '<td class="row-actions">' +
        '<a class="btn btn-small" href="books.html?mode=edit&id=' + b.id + '">Edit</a>' +
        '<button class="btn btn-small btn-danger" type="button" data-delete="' + b.id + '">Delete</button>' +
        '</td></tr>';
    }).join("");

    var catOptions = LibDB.CATEGORIES.map(function (c) {
      return '<option value="' + c + '"' + (c === cat ? " selected" : "") + ">" + c + "</option>";
    }).join("");

    root.innerHTML =
      '<header class="page-head"><h1>Book catalogue</h1>' +
      '<a class="btn btn-primary" href="books.html?mode=add">Add a book</a></header>' +
      '<form class="toolbar" id="filters" role="search">' +
      '<div class="field"><label for="q">Search</label><input id="q" name="q" type="search" value="' + LibDB.escape(params.get("q") || "") + '" placeholder="Title, author, ISBN or category"></div>' +
      '<div class="field"><label for="category">Category</label><select id="category" name="category"><option value="">All categories</option>' + catOptions + '</select></div>' +
      '<div class="field"><label for="availability">Availability</label><select id="availability" name="availability">' +
      '<option value="">Any</option><option value="available"' + (av === "available" ? " selected" : "") + '>Available</option>' +
      '<option value="out"' + (av === "out" ? " selected" : "") + '>All on loan</option></select></div>' +
      '<button class="btn btn-ghost" type="submit">Apply</button></form>' +
      (books.length
        ? '<div class="table-wrap"><table class="data-table"><caption class="sr-only">Books in the catalogue</caption>' +
          '<thead><tr><th scope="col">Title</th><th scope="col">Author</th><th scope="col">ISBN</th><th scope="col">Category</th><th scope="col">Available</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>' +
          "<tbody>" + rows + "</tbody></table></div>"
        : '<div class="empty"><p>No books match your search. Try different terms or add a new book.</p></div>');

    document.getElementById("filters").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target;
      var qs = new URLSearchParams({ q: f.q.value.trim(), category: f.category.value, availability: f.availability.value });
      location.search = qs.toString();
    });

    root.querySelectorAll("[data-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-delete"), 10);
        var book = LibDB.load().books.find(function (b) { return b.id === id; });
        LibUI.confirmDialog("Delete “" + book.title + "”? This cannot be undone.").then(function (yes) {
          if (!yes) return;
          var active = LibDB.load().issues.filter(function (i) { return i.book_id === id && i.status === "issued"; }).length;
          if (active) {
            LibUI.flash("“" + book.title + "” cannot be deleted: " + active + " copy(ies) are on loan. Return them first.", "error");
            return;
          }
          LibDB.update(function (d) { d.books = d.books.filter(function (b) { return b.id !== id; }); });
          LibUI.flash("Book deleted.", "success");
          renderList();
        });
      });
    });
  }

  function validate(form, existingId) {
    var errors = {};
    var db = LibDB.load();
    var isbn = form.isbn.value.replace(/[\s-]/g, "");
    var year = parseInt(form.publication_year.value, 10);
    var copies = parseInt(form.total_copies.value, 10);
    if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) errors.isbn = "ISBN must be 10 or 13 digits.";
    else if (db.books.some(function (b) { return b.isbn === isbn && b.id !== existingId; })) errors.isbn = "A book with this ISBN already exists.";
    if (!form.title.value.trim()) errors.title = "Title is required.";
    if (!form.author.value.trim()) errors.author = "Author is required.";
    if (!form.category.value) errors.category = "Choose a category.";
    if (isNaN(year) || year < 1450 || year > new Date().getFullYear()) errors.publication_year = "Enter a valid publication year.";
    if (isNaN(copies) || copies < 1) errors.total_copies = "Total copies must be at least 1.";
    return { errors: errors, data: {
      isbn: isbn, title: form.title.value.trim(), author: form.author.value.trim(),
      publisher: form.publisher.value.trim(), category: form.category.value,
      publication_year: year, total_copies: copies, shelf_location: form.shelf_location.value.trim()
    } };
  }

  function renderForm(book) {
    var title = book ? "Edit book" : "Add a book";
    var v = book || { isbn: "", title: "", author: "", publisher: "", category: "", publication_year: "", total_copies: 1, shelf_location: "" };
    var catOptions = LibDB.CATEGORIES.map(function (c) {
      return '<option value="' + c + '"' + (c === v.category ? " selected" : "") + ">" + c + "</option>";
    }).join("");
    root.innerHTML =
      '<header class="page-head"><h1>' + title + '</h1></header>' +
      '<form class="card form-card" id="book-form" novalidate><div class="form-grid">' +
      field("isbn", "ISBN", v.isbn, "text", true) +
      field("title", "Title", v.title, "text", true) +
      field("author", "Author", v.author, "text", true) +
      field("publisher", "Publisher", v.publisher, "text", false) +
      '<div class="field"><label for="category">Category</label><select id="category" name="category" required><option value="">Choose</option>' + catOptions + '</select><p class="field-error" id="category-error" hidden></p></div>' +
      field("publication_year", "Publication year", v.publication_year, "number", true) +
      field("total_copies", "Total copies", v.total_copies, "number", true) +
      field("shelf_location", "Shelf location", v.shelf_location, "text", false) +
      '</div><div class="form-actions"><a class="btn btn-ghost" href="books.html">Cancel</a>' +
      '<button class="btn btn-primary" type="submit">Save book</button></div></form>';

    var form = document.getElementById("book-form");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      LibUI.clearErrors(form);
      var res = validate(form, book ? book.id : 0);
      var fails = Object.keys(res.errors);
      if (fails.length) {
        fails.forEach(function (k) { LibUI.setError(k + "-error", res.errors[k]); });
        form.querySelector("[id='" + fails[0] + "']").focus();
        return;
      }
      var db = LibDB.update(function (d) {
        if (book) {
          var on = book.total_copies - book.available_copies;
          if (res.data.total_copies < on) {
            return { error: on + " copies are on loan, so total cannot be lower." };
          }
          var idx = d.books.findIndex(function (b) { return b.id === book.id; });
          var nb = d.books[idx];
          nb.available_copies += res.data.total_copies - nb.total_copies;
          Object.assign(nb, res.data);
        } else {
          d.books.push(Object.assign({}, res.data, {
            id: LibDB.uid(d.books), available_copies: res.data.total_copies, added_date: LibDB.today()
          }));
        }
        return {};
      });
      if (db.error) { LibUI.setError("total_copies-error", db.error); return; }
      LibUI.flash(book ? "Book details updated." : "Book added to the catalogue.", "success");
      location.href = "books.html";
    });
  }

  function field(name, label, value, type, required) {
    return '<div class="field"><label for="' + name + '">' + label + '</label>' +
      '<input id="' + name + '" name="' + name + '" type="' + type + '"' + (required ? " required" : "") +
      ' value="' + LibDB.escape(value) + '"><p class="field-error" id="' + name + '-error" hidden></p></div>';
  }

  if (mode === "add") renderForm(null);
  else if (mode === "edit") {
    var b = LibDB.load().books.find(function (x) { return x.id === editId; });
    if (!b) { LibUI.flash("Book not found.", "error"); location.href = "books.html"; }
    else renderForm(b);
  } else renderList();
})();