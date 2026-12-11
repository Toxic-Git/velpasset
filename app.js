/* Velpasset – venteliste v2. Vanilla JS uden byggetrin. Safari-venlig (ingen optional chaining,
   nullish coalescing, replaceAll, structuredClone, Object.hasOwn eller top-level await).
   Tilmelding = kun e-mail (5 sekunder). Bilmodel, årgang og interesser spørges der om bagefter, og det er valgfrit. */
(function () {
  "use strict";

  /* ======= Indstillinger: ret her ======= */
  var CONFIG = {
    // URL fra Google Apps Script (Implementer > Webapp). Tom = tilmelding er ikke åbnet endnu.
    ENDPOINT: "https://script.google.com/macros/s/AKfycbyCHl4e3D8yWnXdMEdPzkg4WK3oUPZAT37buzdTgoaEnXGgfHdeHw9swxK_wcwnouvS3A/exec",
    CONTACT_EMAIL: "wilenoliver3@gmail.com",
    CONSENT_VERSION: "v2-2026-12-08",
    STORAGE_KEY: "velpasset-venteliste",
    THEME_KEY: "velpasset-tema" // samme nøgle som scriptet i <head>
  };

  /* Alle elbilmærker og -modeller i Danmark, jf. 18_elbilmaerker_dk.md (Tesla med fra D-032).
     Frunk-indsats ved åbning findes kun til modellerne i FRUNK. */
  var CATALOG = [
    ["Audi", ["Q4 e-tron", "Q6 e-tron", "A6 e-tron", "Q8 e-tron", "e-tron GT"]],
    ["BMW", ["iX1", "iX2", "iX3", "i4", "i5", "iX"]],
    ["BYD", ["Atto 2", "Atto 3", "Dolphin", "Dolphin Surf", "Seal", "Sealion 7"]],
    ["Citroën", ["ë-C3", "ë-C3 Aircross", "ë-C4 / ë-C4 X"]],
    ["Cupra", ["Born", "Tavascan"]],
    ["Dacia", ["Spring"]],
    ["Fiat", ["500e", "Grande Panda", "600e"]],
    ["Ford", ["Explorer", "Capri", "Puma Gen-E", "Mustang Mach-E"]],
    ["Hyundai", ["Kona Electric", "Ioniq 5", "Ioniq 6", "Inster"]],
    ["Jeep", ["Avenger"]],
    ["Kia", ["EV3", "EV4", "EV6", "EV9", "Niro EV"]],
    ["Leapmotor", ["T03", "C10", "B10"]],
    ["Lexus", ["RZ", "UX 300e"]],
    ["Lynk & Co", ["02"]],
    ["Mercedes-Benz", ["EQA", "EQB", "EQE", "CLA (elektrisk)", "GLC (elektrisk)"]],
    ["MG", ["MG4", "S5", "ZS EV"]],
    ["Mini", ["Cooper E / SE", "Aceman", "Countryman E"]],
    ["Nissan", ["Ariya", "Leaf"]],
    ["Opel", ["Corsa Electric", "Mokka Electric", "Frontera", "Grandland Electric"]],
    ["Peugeot", ["e-208", "e-2008", "e-308", "e-3008", "e-5008"]],
    ["Polestar", ["2", "3", "4"]],
    ["Porsche", ["Taycan", "Macan Electric"]],
    ["Renault", ["5 E-Tech", "4 E-Tech", "Mégane E-Tech", "Scénic E-Tech"]],
    ["Škoda", ["Elroq", "Enyaq", "Epiq"]],
    ["Smart", ["#1", "#3"]],
    ["Subaru", ["Solterra"]],
    ["Tesla", ["Model 3", "Model Y", "Model S", "Model X"]],
    ["Toyota", ["bZ4X", "C-HR+", "Urban Cruiser"]],
    ["Volkswagen", ["ID.3", "ID.4 / ID.5", "ID.7", "ID. Buzz", "ID. Polo"]],
    ["Volvo", ["EX30", "EX40 / EC40", "EX90"]],
    ["Xpeng", ["G6", "G9"]],
    ["Zeekr", ["001", "7X"]]
  ];
  var FRUNK = {
    "Volkswagen|ID.4 / ID.5": "",
    "Škoda|Enyaq": "til og med 2025",
    "Audi|Q4 e-tron": "",
    "Hyundai|Kona Electric": "1. generation"
  };
  var FRUNK_ORDER = ["Volkswagen|ID.4 / ID.5", "Škoda|Enyaq", "Audi|Q4 e-tron", "Hyundai|Kona Electric"];
  var BRAND_SHORT = { "Mercedes-Benz": "Mercedes" };

  function slug(t) {
    return t.toLowerCase().replace(/[šš]/g, "s").replace(/ë/g, "e").replace(/é/g, "e").replace(/&/g, "og").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  var MODELS = [];
  CATALOG.forEach(function (row) {
    row[1].forEach(function (name) {
      var key = row[0] + "|" + name;
      MODELS.push({
        id: slug(row[0]) + "-" + slug(name),
        brand: row[0],
        brandShort: BRAND_SHORT[row[0]] || "",
        name: name,
        frunk: Object.prototype.hasOwnProperty.call(FRUNK, key) ? "ja" : "nej",
        frunkNote: FRUNK[key] || ""
      });
    });
  });
  var OTHER_ID = "anden";

  /* ======= Tilstand ======= */
  var state = { email: "", token: "" };

  /* ======= Hjælpere ======= */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) { el.textContent = text; } }
  function findModel(id) {
    for (var i = 0; i < MODELS.length; i++) { if (MODELS[i].id === id) { return MODELS[i]; } }
    return null;
  }
  function modelLabel(m) { return m ? m.brand + " " + m.name : ""; }
  function isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254; }
  function getParam(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ""; } catch (e) { return ""; }
  }
  function storageGet() {
    try { return JSON.parse(window.localStorage.getItem(CONFIG.STORAGE_KEY) || "null"); } catch (e) { return null; }
  }
  function storageSet(v) {
    try { window.localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(v)); } catch (e) { /* privat browsing: ignorer */ }
  }
  function setStatus(id, msg, isError) {
    var el = $(id);
    if (!el) { return; }
    el.textContent = msg;
    if (isError) { el.classList.add("is-error"); } else { el.classList.remove("is-error"); }
  }

  /* ======= Opbygning ======= */
  function buildModelSelect() {
    var sel = $("model");
    if (!sel) { return; }
    var groups = {};
    var order = [];
    MODELS.forEach(function (m) {
      if (!groups[m.brand]) { groups[m.brand] = document.createElement("optgroup"); groups[m.brand].label = m.brand; order.push(m.brand); }
      var opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = (m.brandShort || m.brand) + " " + m.name; // mærket står med, så det lukkede felt ikke kun viser fx "2"
      groups[m.brand].appendChild(opt);
    });
    order.forEach(function (b) { sel.appendChild(groups[b]); });
    var other = document.createElement("option");
    other.value = OTHER_ID;
    other.textContent = "Anden elbil";
    sel.appendChild(other);
  }

  function buildYearSelect() {
    var sel = $("year");
    if (!sel) { return; }
    var newest = new Date().getFullYear() + 1;
    for (var y = newest; y >= 2015; y--) {
      var opt = document.createElement("option");
      opt.value = String(y);
      opt.textContent = String(y);
      sel.appendChild(opt);
    }
    ["Ældre", "Ved ikke"].forEach(function (label) {
      var o = document.createElement("option");
      o.value = label;
      o.textContent = label;
      sel.appendChild(o);
    });
  }

  function checkedInterests() {
    var boxes = document.querySelectorAll('#car-form input[name="interest"]');
    var out = [];
    for (var i = 0; i < boxes.length; i++) {
      if (boxes[i].checked) { out.push(boxes[i].value); }
    }
    return out;
  }

  function modelItem(m, note) {
    var li = document.createElement("li");
    li.setAttribute("data-model", m.id);
    var brand = document.createElement("span");
    brand.className = "brand";
    brand.textContent = m.brandShort || m.brand;
    li.appendChild(brand);
    li.appendChild(document.createTextNode(m.name));
    if (note) {
      var n = document.createElement("span");
      n.className = "note";
      n.textContent = note;
      li.appendChild(n);
    }
    return li;
  }

  function buildLists() {
    var frunk = $("list-frunk");
    var brands = $("list-brands");
    if (frunk) {
      FRUNK_ORDER.forEach(function (key) {
        for (var i = 0; i < MODELS.length; i++) {
          var m = MODELS[i];
          if (m.brand + "|" + m.name === key) { frunk.appendChild(modelItem(m, m.frunkNote)); }
        }
      });
    }
    if (brands) {
      CATALOG.forEach(function (row) {
        var li = document.createElement("li");
        li.setAttribute("data-brand", row[0]);
        li.textContent = row[0];
        brands.appendChild(li);
      });
    }
  }

  function wireContactLinks() {
    var links = document.querySelectorAll(".contact-link");
    for (var i = 0; i < links.length; i++) { links[i].setAttribute("href", "mailto:" + CONFIG.CONTACT_EMAIL); }
  }

  function highlight(id) {
    var m = findModel(id);
    var rows = document.querySelectorAll(".model-list li");
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute("data-model") === id) { rows[i].classList.add("is-picked"); }
      else { rows[i].classList.remove("is-picked"); }
    }
    var chips = document.querySelectorAll(".brand-list li");
    for (var j = 0; j < chips.length; j++) {
      if (m && chips[j].getAttribute("data-brand") === m.brand) { chips[j].classList.add("is-picked"); }
      else { chips[j].classList.remove("is-picked"); }
    }
  }

  /* ======= Netværk ======= */
  function post(payload) {
    var body = JSON.stringify(payload);
    return fetch(CONFIG.ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body, redirect: "follow" })
      .then(function (res) { return res.json(); })
      .catch(function () {
        // Kan svaret ikke læses (CORS), sendes igen uden at læse svaret.
        return fetch(CONFIG.ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body })
          .then(function () { return { ok: true, unverified: true }; });
      });
  }
  function isDemo() { return getParam("demo") === "1"; }
  function fakeResponse(res) { return new Promise(function (resolve) { setTimeout(function () { resolve(res); }, 600); }); }

  /* ======= Tilmelding (kun e-mail) ======= */
  function setBusy(busy) {
    var btn = $("submit");
    if (btn) { btn.disabled = busy; }
    setText("submit-label", busy ? "Sender …" : "Giv mig besked");
  }

  function showEmailError(msg) {
    var input = $("email");
    if (input) { input.setAttribute("aria-invalid", "true"); if (input.focus) { input.focus(); } }
    setText("email-error", msg);
  }
  function clearEmailError() {
    var input = $("email");
    if (input) { input.removeAttribute("aria-invalid"); }
    setText("email-error", "");
  }

  function onSubmit(ev) {
    ev.preventDefault();
    setStatus("form-status", "", false);
    var input = $("email");
    var email = input ? input.value.trim().toLowerCase() : "";
    if (!isValidEmail(email)) {
      showEmailError(email ? "Tjek mailadressen. Den ser ikke helt rigtig ud." : "Skriv din mail.");
      return;
    }
    clearEmailError();
    if (!CONFIG.ENDPOINT && !isDemo()) {
      setStatus("form-status", "Tilmeldingen er ikke åbnet helt endnu. Prøv igen om lidt, eller skriv til " + CONFIG.CONTACT_EMAIL + ".", true);
      return;
    }
    var hp = $("website");
    var payload = {
      email: email,
      consent: true,
      consentVersion: CONFIG.CONSENT_VERSION,
      source: (getParam("kilde") || getParam("utm_source")).slice(0, 60),
      website: hp ? hp.value : ""
    };
    setBusy(true);
    var p = isDemo() ? fakeResponse({ ok: true, token: "demo" }) : post(payload);
    p.then(function (res) {
      setBusy(false);
      if (res && res.ok) { showDone(email, res); return; }
      if (res && res.error === "email") { showEmailError("Tjek mailadressen. Den ser ikke helt rigtig ud."); return; }
      setStatus("form-status", "Noget gik galt. Prøv igen om et øjeblik.", true);
    }).catch(function () {
      setBusy(false);
      setStatus("form-status", "Vi kunne ikke få forbindelse. Tjek dit net og prøv igen.", true);
    });
  }

  function showDone(email, res) {
    state.email = email;
    state.token = res && res.token ? String(res.token) : "";
    var formView = $("form-view");
    var doneView = $("done-view");
    if (formView) { formView.hidden = true; }
    if (doneView) { doneView.hidden = false; }
    var dup = !!(res && res.duplicate);
    setText("done-title", dup ? "Du står allerede på listen." : "Tak! Vi giver dig besked.");
    setText("done-text", "Vi skriver til " + email + ", når vi åbner.");
    var carForm = $("car-form");
    // Bilspørgsmålet kræver token fra en ny tilmelding (ellers kan rækken ikke opdateres).
    if (carForm) { carForm.hidden = !state.token; }
    storageSet({ email: email, at: new Date().toISOString() });
    if (doneView && doneView.focus) { doneView.focus(); }
  }

  /* ======= Valgfri bilmodel efter tilmelding ======= */
  function onModelChange() {
    var sel = $("model");
    var wrap = $("other-wrap");
    if (!sel) { return; }
    if (wrap) { wrap.hidden = sel.value !== OTHER_ID; }
    highlight(sel.value);
    setStatus("car-status", "", false);
  }

  function onCarSave(ev) {
    ev.preventDefault();
    var sel = $("model");
    var other = $("other");
    var yearSel = $("year");
    var model = sel ? sel.value : "";
    var year = yearSel ? yearSel.value : "";
    var interests = checkedInterests();
    if (year && !model) { setStatus("car-status", "Vælg også, hvilken elbil du kører.", true); return; }
    if (!model && !interests.length) { setStatus("car-status", "Vælg din bil eller det, du mangler – eller spring over.", true); return; }
    var otherText = other && model === OTHER_ID ? other.value.trim() : "";
    if (model === OTHER_ID && !otherText) { setStatus("car-status", "Skriv, hvilken elbil du kører.", true); return; }
    var m = findModel(model);
    var label = model ? (m ? modelLabel(m) : "Anden elbil") : "";
    var payload = {
      action: "update",
      email: state.email,
      token: state.token,
      model: label,
      otherModel: otherText,
      year: year,
      interests: interests.join(", ")
    };
    var parts = [];
    if (label) { parts.push((otherText || label) + (year && year !== "Ved ikke" ? " (" + year + ")" : "")); }
    if (interests.length) { parts.push(interests.join(", ").toLowerCase()); }
    var btn = $("car-save");
    if (btn) { btn.disabled = true; }
    var p = isDemo() ? fakeResponse({ ok: true }) : post(payload);
    p.then(function (res) {
      if (btn) { btn.disabled = false; }
      if (res && res.ok) {
        setStatus("car-status", "Tak. Vi har noteret " + parts.join(" og ") + ".", false);
        return;
      }
      setStatus("car-status", "Det blev ikke gemt. Prøv igen.", true);
    }).catch(function () {
      if (btn) { btn.disabled = false; }
      setStatus("car-status", "Vi kunne ikke få forbindelse. Prøv igen.", true);
    });
  }

  /* ======= Deling ======= */
  function onShare() {
    var url = window.location.origin + window.location.pathname + "?kilde=deling";
    var data = { title: "Velpasset", text: "Tilbehør til elbiler, tjekket til model og årgang. Skriv dig op:", url: url };
    if (navigator.share) {
      navigator.share(data).catch(function () { /* brugeren lukkede delingen */ });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { setText("share-status", "Linket er kopieret."); },
        function () { setText("share-status", "Kopiér linket: " + url); });
      return;
    }
    setText("share-status", "Kopiér linket: " + url);
  }

  /* ======= Lyst/mørkt tema ======= */
  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }
  function savedTheme() {
    var t = null;
    try { t = window.localStorage.getItem(CONFIG.THEME_KEY); } catch (e) { t = null; }
    return t === "light" || t === "dark" ? t : null;
  }
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) { meta.setAttribute("content", t === "light" ? "#f5f3ee" : "#0b0e14"); }
    var btn = $("theme-toggle");
    if (btn) { btn.setAttribute("aria-label", t === "light" ? "Skift til mørkt tema" : "Skift til lyst tema"); }
  }
  function onThemeToggle() {
    var next = currentTheme() === "light" ? "dark" : "light";
    applyTheme(next);
    try { window.localStorage.setItem(CONFIG.THEME_KEY, next); } catch (e) { /* privat browsing: valget gælder kun denne visning */ }
  }
  function initTheme() {
    applyTheme(currentTheme());
    var btn = $("theme-toggle");
    if (btn) { btn.addEventListener("click", onThemeToggle); }
    if (!window.matchMedia) { return; }
    var mq = window.matchMedia("(prefers-color-scheme: light)");
    var follow = function () { if (!savedTheme()) { applyTheme(mq.matches ? "light" : "dark"); } };
    if (mq.addEventListener) { mq.addEventListener("change", follow); }
    else if (mq.addListener) { mq.addListener(follow); } // Safari før 14
  }

  function restorePrevious() {
    var prev = storageGet();
    if (prev && prev.email) {
      setStatus("form-status", "Du skrev dig op med " + prev.email + " på denne enhed.", false);
    }
  }

  function init() {
    initTheme();
    buildModelSelect();
    buildYearSelect();
    buildLists();
    wireContactLinks();
    var form = $("signup");
    if (form) { form.addEventListener("submit", onSubmit); }
    var email = $("email");
    if (email) { email.addEventListener("input", function () { if (email.getAttribute("aria-invalid")) { clearEmailError(); } }); }
    var carForm = $("car-form");
    if (carForm) { carForm.addEventListener("submit", onCarSave); }
    var model = $("model");
    if (model) {
      model.addEventListener("change", onModelChange);
      var pre = getParam("model"); // modelsiderne linker med ?model=<id>, så bilen er valgt på forhånd
      if (pre && findModel(pre)) { model.value = pre; onModelChange(); }
    }
    var yearSel = $("year");
    if (yearSel) { yearSel.addEventListener("change", function () { setStatus("car-status", "", false); }); }
    var boxes = document.querySelectorAll('#car-form input[name="interest"]');
    for (var b = 0; b < boxes.length; b++) { boxes[b].addEventListener("change", function () { setStatus("car-status", "", false); }); }
    var share = $("share");
    if (share) { share.addEventListener("click", onShare); }
    restorePrevious();
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
  else { init(); }
})();
