/* Velpasset – venteliste v2. Vanilla JS uden byggetrin. Safari-venlig (ingen optional chaining,
   nullish coalescing, replaceAll, structuredClone, Object.hasOwn eller top-level await).
   Tilmelding = kun e-mail (5 sekunder). Bilmodel spørges der om bagefter, og det er valgfrit. */
(function () {
  "use strict";

  /* ======= Indstillinger: ret her ======= */
  var CONFIG = {
    // URL fra Google Apps Script (Implementer > Webapp). Tom = tilmelding er ikke åbnet endnu.
    ENDPOINT: "https://script.google.com/macros/s/AKfycbyCHl4e3D8yWnXdMEdPzkg4WK3oUPZAT37buzdTgoaEnXGgfHdeHw9swxK_wcwnouvS3A/exec",
    CONTACT_EMAIL: "kontakt@velpasset.dk",
    CONSENT_VERSION: "v2-2026-12-08",
    STORAGE_KEY: "velpasset-venteliste"
  };

  /* frunk: "ja" = ved åbning. maatter: "undersoges" = vi taler med producenter. */
  var MODELS = [
    { id: "vw-id4", brand: "Volkswagen", name: "ID.4 / ID.5", frunk: "ja", maatter: "undersoges" },
    { id: "skoda-enyaq", brand: "Škoda", name: "Enyaq", frunk: "ja", frunkNote: "til og med 2025", maatter: "undersoges" },
    { id: "audi-q4", brand: "Audi", name: "Q4 e-tron", frunk: "ja", maatter: "undersoges" },
    { id: "hyundai-kona", brand: "Hyundai", name: "Kona Electric", frunk: "ja", frunkNote: "1. generation", maatter: "undersoges" },
    { id: "skoda-elroq", brand: "Škoda", name: "Elroq", frunk: "nej", maatter: "undersoges" },
    { id: "vw-id3", brand: "Volkswagen", name: "ID.3", frunk: "nej", maatter: "undersoges" },
    { id: "vw-id7", brand: "Volkswagen", name: "ID.7", frunk: "nej", maatter: "undersoges" },
    { id: "vw-idbuzz", brand: "Volkswagen", name: "ID. Buzz", frunk: "nej", maatter: "undersoges" },
    { id: "cupra-born", brand: "Cupra", name: "Born", frunk: "nej", maatter: "undersoges" },
    { id: "cupra-tavascan", brand: "Cupra", name: "Tavascan", frunk: "nej", maatter: "undersoges" },
    { id: "volvo-ex30", brand: "Volvo", name: "EX30", frunk: "nej", maatter: "undersoges" },
    { id: "kia-ev3", brand: "Kia", name: "EV3", frunk: "nej", maatter: "undersoges" },
    { id: "bmw-ix1", brand: "BMW", name: "iX1", frunk: "nej", maatter: "undersoges" },
    { id: "renault-5", brand: "Renault", name: "5 E-Tech", frunk: "nej", maatter: "undersoges" },
    { id: "toyota-bz4x", brand: "Toyota", name: "bZ4X", frunk: "nej", maatter: "undersoges" },
    { id: "toyota-chr", brand: "Toyota", name: "C-HR+", frunk: "nej", maatter: "undersoges" },
    { id: "xpeng-g6", brand: "Xpeng", name: "G6", frunk: "nej", maatter: "undersoges" },
    { id: "mb-cla", brand: "Mercedes-Benz", brandShort: "Mercedes", name: "CLA (elektrisk)", frunk: "nej", maatter: "undersoges" },
    { id: "mb-glc", brand: "Mercedes-Benz", brandShort: "Mercedes", name: "GLC (elektrisk)", frunk: "nej", maatter: "undersoges" }
  ];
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
    MODELS.slice().sort(function (a, b) {
      return a.brand === b.brand ? a.name.localeCompare(b.name, "da") : a.brand.localeCompare(b.brand, "da");
    }).forEach(function (m) {
      if (!groups[m.brand]) { groups[m.brand] = document.createElement("optgroup"); groups[m.brand].label = m.brand; order.push(m.brand); }
      var opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.name;
      groups[m.brand].appendChild(opt);
    });
    order.forEach(function (b) { sel.appendChild(groups[b]); });
    var other = document.createElement("option");
    other.value = OTHER_ID;
    other.textContent = "Anden elbil";
    sel.appendChild(other);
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
    var maatter = $("list-maatter");
    MODELS.forEach(function (m) {
      if (frunk && m.frunk === "ja") { frunk.appendChild(modelItem(m, m.frunkNote)); }
      if (maatter && m.maatter !== "nej") { maatter.appendChild(modelItem(m, "")); }
    });
  }

  function wireContactLinks() {
    var links = document.querySelectorAll(".contact-link");
    for (var i = 0; i < links.length; i++) { links[i].setAttribute("href", "mailto:" + CONFIG.CONTACT_EMAIL); }
  }

  function highlight(id) {
    var rows = document.querySelectorAll(".model-list li");
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute("data-model") === id) { rows[i].classList.add("is-picked"); }
      else { rows[i].classList.remove("is-picked"); }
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
    if (!sel || !sel.value) { setStatus("car-status", "Vælg en model, eller spring over.", true); return; }
    var m = findModel(sel.value);
    var otherText = other && sel.value === OTHER_ID ? other.value.trim() : "";
    if (sel.value === OTHER_ID && !otherText) { setStatus("car-status", "Skriv, hvilken elbil du kører.", true); return; }
    var label = m ? modelLabel(m) : "Anden elbil";
    var payload = { action: "update", email: state.email, token: state.token, model: label, otherModel: otherText };
    var btn = $("car-save");
    if (btn) { btn.disabled = true; }
    var p = isDemo() ? fakeResponse({ ok: true }) : post(payload);
    p.then(function (res) {
      if (btn) { btn.disabled = false; }
      if (res && res.ok) {
        setStatus("car-status", "Tak. Vi har noteret " + (otherText || label) + ".", false);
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
    var data = { title: "Velpasset", text: "Tilbehør, der passer til din elbil. Skriv dig op:", url: url };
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

  function restorePrevious() {
    var prev = storageGet();
    if (prev && prev.email) {
      setStatus("form-status", "Du skrev dig op med " + prev.email + " på denne enhed.", false);
    }
  }

  function init() {
    buildModelSelect();
    buildLists();
    wireContactLinks();
    var form = $("signup");
    if (form) { form.addEventListener("submit", onSubmit); }
    var email = $("email");
    if (email) { email.addEventListener("input", function () { if (email.getAttribute("aria-invalid")) { clearEmailError(); } }); }
    var carForm = $("car-form");
    if (carForm) { carForm.addEventListener("submit", onCarSave); }
    var model = $("model");
    if (model) { model.addEventListener("change", onModelChange); }
    var share = $("share");
    if (share) { share.addEventListener("click", onShare); }
    restorePrevious();
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
  else { init(); }
})();
