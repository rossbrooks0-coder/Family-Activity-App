// Shared building blocks used by all the screens.
// Opened from an iPhone's Home Screen: lets the page keep clear of the clock and battery
if (navigator.standalone) document.documentElement.classList.add("ios-app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const UI = {
  app: document.getElementById("app"),
  topbar: document.getElementById("topbar"),
  nav: document.querySelector(".bottom-nav"),

  // Draw a screen. opts: { tab, top, html, nav }
  screen({ tab = "", top = "", html = "", nav = true }) {
    this.topbar.innerHTML = top;
    this.topbar.hidden = !top;
    this.app.innerHTML = html;
    this.nav.hidden = !nav;
    document.body.classList.toggle("no-nav", !nav);
    document.body.classList.toggle("no-top", !top);
    document.body.classList.remove("explore-mode", "explore-map", "map-card-open", "detail-mode");
    this.setTab(tab);
    this.app.classList.remove("enter");
    void this.app.offsetWidth; // restart the fade-in animation
    this.app.classList.add("enter");
    const back = $("#back", this.topbar);
    if (back) back.addEventListener("click", () => goBack(back.dataset.fallback || "#/"));
  },

  setTab(tab) {
    $$(".bottom-nav a").forEach((a) => {
      const on = a.dataset.tab === tab;
      a.classList.toggle("active", on);
      on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    });
  },

  title: (t) => `<h1>${t}</h1>`,
  backBar: (title = "", fallback = "#/", extra = "") =>
    `<button class="icon-btn" id="back" data-fallback="${fallback}" aria-label="Back">${icon("arrow-left", 20)}</button>
     ${title ? `<h1 class="bar-title">${title}</h1>` : ""}<div class="spacer"></div>${extra}`,
};

function goBack(fallback) {
  if (history.state && history.state.inApp) history.back();
  else location.hash = fallback;
}

// Section heading with the dotted trail line (the app's signature detail)
const trailTitle = (text, extra = "") => `<h2 class="trail-title"><span>${text}</span>${extra}</h2>`;

// ---------- Cards ----------
// Quiet photo slot until real photos arrive: a plain surface with the type's icon
function photoSlotHTML(a, size = 28) {
  return `<div class="photo-slot" role="img" aria-label="Photo of ${esc(a.name)} to come">${icon(TYPES[a.type], size)}</div>`;
}

function tagsFor(a, max = 3) {
  const tags = TAG_PRIORITY.filter((f) => a.facilities.includes(f)).slice(0, max).map((f) => FACILITIES[f].label);
  if (a.free) tags.unshift("Free");
  if (a.rainy) tags.push("Rainy day option");
  return tags.slice(0, max + 1);
}

// Place card: swipeable photos with the type and heart on top, details underneath
function cardHTML(a, { save = true } = {}) {
  const dist = formatDistance(distanceKm(a));
  const saved = isSaved(a.id);
  const photos = photosFor(a);
  const rating = a.reviews.length ? (a.reviews.reduce((t, r) => t + r.rating, 0) / a.reviews.length).toFixed(1) : "";
  const ages = a.ageMin === 0 && a.ageMax >= 12 ? "All ages" : `Ages ${a.ageMin}–${a.ageMax}`;
  return `
    <a class="card" href="#/activity/${a.id}">
      <div class="card-photo">
        <div class="card-photos" data-photos>${photos.map((src, i) =>
          `<img src="${src}" alt="${i ? "" : "Photo of " + esc(a.name)}" loading="lazy" decoding="async" onload="this.classList.add('loaded')">`).join("")}</div>
        <span class="card-type">${icon(TYPES[a.type], 16)}${esc(a.type)}</span>
        ${photos.length > 1 ? `<span class="card-dots" aria-hidden="true">${photos.map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</span>` : ""}
      </div>
      ${save ? `<button type="button" class="card-save" data-save="${a.id}" aria-pressed="${saved}" aria-label="${saved ? "Remove " + esc(a.name) + " from saved" : "Save " + esc(a.name)}">${icon("heart", 20)}</button>` : ""}
      <div class="card-body">
        ${rating ? `<p class="card-rating"><span class="star">${icon("star", 15)}</span>${rating}<span class="sr-only"> out of 5</span></p>` : ""}
        <h3>${esc(a.name)}</h3>
        <p class="card-stats">
          <span>${icon("map-pin", 16)}${dist ? `${dist} away` : esc(a.location)}</span>
          <span>${icon("clock", 16)}${esc(a.duration)}</span>
          <span>${icon("users", 16)}${ages}</span>
        </p>
      </div>
    </a>`;
}

// Photo dots glide with the swipe: each dot stretches as its photo slides into view
function paintDots(strip, dots) {
  if (!strip || !dots.length || !strip.clientWidth) return;
  const pos = strip.scrollLeft / strip.clientWidth;
  dots.forEach((d, i) => {
    const t = Math.max(0, 1 - Math.abs(pos - i)); // 1 = this photo is fully showing
    d.style.width = `${6 + 12 * t}px`;
    d.style.opacity = String(0.55 + 0.45 * t);
    d.classList.toggle("on", t > 0.5);
  });
}
function followDots(strip, dots) {
  if (!strip) return;
  strip.addEventListener("scroll", () => paintDots(strip, dots), { passive: true });
}
// Cards on Explore and Saved: scroll doesn't bubble, so listen on capture
document.addEventListener("scroll", (e) => {
  const strip = e.target;
  if (!strip.matches || !strip.matches("[data-photos]")) return;
  paintDots(strip, [...strip.parentElement.querySelectorAll(".card-dots i")]);
}, true);

// Heart on a card: save or unsave without opening the place
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-save]");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const a = byId(b.dataset.save);
  const on = toggleSaved(a.id);
  b.setAttribute("aria-pressed", on);
  b.setAttribute("aria-label", on ? `Remove ${a.name} from saved` : `Save ${a.name}`);
  toast(on ? "Saved" : "Removed from saved");
  // On the Saved page, unsaving takes the card away
  if (!on && /^#\/saved/.test(location.hash)) route();
}, true);

// Small square thumbnail used in lists
const thumbHTML = (iconName) => `<span class="thumb">${icon(iconName, 20)}</span>`;

const stars = (n) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));

function emptyHTML(sym, title, text, button = "") {
  return `<div class="empty"><span class="empty-icon">${icon(sym, 28)}</span><h2>${title}</h2><p>${text}</p>${button}</div>`;
}

// ---------- Badges (stitched patches) ----------
function badgeHTML(b, earned = true, size = 64) {
  return `<span class="patch ${earned ? "earned" : ""}" style="--patch:${b.colour};--size:${size}px">${icon(b.icon, Math.round(size * 0.42))}</span>`;
}

// ---------- Toast (little message at the bottom) ----------
let toastTimer;
function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

// ---------- Bottom sheet (panel that slides up) ----------
// options.close: false leaves out the X (the sheet can still be swiped down or closed by tapping outside)
function openSheet(title, bodyHTML, onMount, { close = true } = {}) {
  closeSheet();
  const t = $("#toast");
  if (t) t.classList.remove("show");
  const wrap = document.createElement("div");
  wrap.className = "sheet-wrap";
  wrap.innerHTML = `
    <div class="sheet-backdrop"></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-handle"></div>
      <header class="sheet-head"><h2>${title}</h2>${close ? `<button class="icon-btn small" data-close aria-label="Close">${icon("x", 18)}</button>` : ""}</header>
      <div class="sheet-body">${bodyHTML}</div>
    </section>`;
  document.body.appendChild(wrap);
  document.body.classList.add("sheet-open");
  requestAnimationFrame(() => wrap.classList.add("open"));
  wrap.querySelector(".sheet-backdrop").addEventListener("click", closeSheet);
  const x = wrap.querySelector("[data-close]");
  if (x) x.addEventListener("click", closeSheet);
  enableSheetSwipe(wrap.querySelector(".sheet"));
  if (onMount) onMount(wrap.querySelector(".sheet"));
  return wrap;
}

// Drag a sheet down to close it: from its top edge, or from anywhere once its contents are scrolled to the top
function enableSheetSwipe(sheet) {
  const body = sheet.querySelector(".sheet-body");
  let startY = null, dy = 0, dragging = false, startTime = 0;
  sheet.addEventListener("touchstart", (e) => {
    const onTop = !body.contains(e.target) || body.scrollTop <= 0;
    startY = onTop ? e.touches[0].clientY : null;
    dy = 0; dragging = false; startTime = Date.now();
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (startY == null) return;
    dy = e.touches[0].clientY - startY;
    if (!dragging && dy > 8 && (body.scrollTop <= 0 || !body.contains(e.target))) dragging = true;
    if (!dragging) return;
    if (e.cancelable) e.preventDefault();
    sheet.style.transition = "none";
    sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
  }, { passive: false });
  sheet.addEventListener("touchend", () => {
    if (!dragging) { startY = null; return; }
    const fast = dy / Math.max(1, Date.now() - startTime) > 0.6;
    sheet.style.transition = "";
    if (dy > 120 || (fast && dy > 40)) {
      sheet.style.transform = "translateY(100%)";
      closeSheet();
    } else {
      sheet.style.transform = "";
    }
    startY = null; dragging = false;
  });
}
function closeSheet() {
  const w = $(".sheet-wrap");
  if (!w) return;
  document.body.classList.remove("sheet-open");
  w.classList.remove("open");
  setTimeout(() => w.remove(), 250);
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

// ---------- Reusable pickers ----------
const ageLabel = (age) => (age === 0 ? "Under 1" : `${age} yr${age === 1 ? "" : "s"}`);

// Options: [{ value, label, icon? }]
function chipGroup(name, options, selected, { multi = true } = {}) {
  return `<div class="chip-wrap" data-group="${name}" data-multi="${multi}">
    ${options.map((o) => `<button type="button" class="chip" data-value="${esc(o.value)}" aria-pressed="${selected.includes(o.value)}">${o.icon ? icon(o.icon, 16) : ""}${o.label}</button>`).join("")}
  </div>`;
}
function bindChipGroups(root) {
  $$(".chip-wrap", root).forEach((g) => {
    g.addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      if (g.dataset.multi === "true") b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
      else $$(".chip", g).forEach((c) => c.setAttribute("aria-pressed", c === b));
      g.dispatchEvent(new CustomEvent("change", { bubbles: true }));
    });
  });
}
const chipValues = (root, name) => $$(`.chip-wrap[data-group="${name}"] .chip[aria-pressed="true"]`, root).map((c) => c.dataset.value);
const facilityOptions = () => Object.keys(FACILITIES).map((k) => ({ value: k, label: FACILITIES[k].label, icon: FACILITIES[k].icon }));
const typeOptions = () => Object.keys(TYPES).map((t) => ({ value: t, label: t, icon: TYPES[t] }));

// Row of activity types with icons (home and explore)
function typeRowHTML(current) {
  return `<div class="type-row" role="group" aria-label="Type of place">
    ${["All", ...Object.keys(TYPES)].map((t) => `<button class="type-chip" data-type="${t}" aria-pressed="${t === current}">${icon(t === "All" ? "layout-grid" : TYPES[t], 18)}<span>${t === "All" ? "All" : pluralType(t)}</span></button>`).join("")}
  </div>`;
}

// Children editor (used in welcome screens and profile)
function childrenEditorHTML() {
  const kids = Store.s.children;
  return `
    ${kids.length ? `<div class="list-card">${kids.map((k) => `
        <div class="row">
          <span class="initial">${esc((k.name || "C").charAt(0).toUpperCase())}</span>
          <span class="row-text"><strong>${esc(k.name || "Child")}</strong><small>${ageLabel(k.age)}</small></span>
          <button type="button" class="icon-btn small" data-remove="${k.id}" aria-label="Remove ${esc(k.name || "child")}">${icon("x", 16)}</button>
        </div>`).join("")}</div>` : ""}
    <div class="form-card">
      <label class="field-label" for="kid-name">Name (optional)</label>
      <input id="kid-name" class="input" placeholder="e.g. Isla" maxlength="30" autocomplete="off" />
      <span class="field-label">Age</span>
      ${chipGroup("kid-age", Array.from({ length: 13 }, (_, i) => ({ value: String(i), label: i === 0 ? "Under 1" : String(i) })), [], { multi: false })}
      <button type="button" class="btn btn-secondary full" id="add-kid">${icon("plus", 18)}Add child</button>
    </div>`;
}
function bindChildrenEditor(root, rerender) {
  bindChipGroups(root);
  $$("[data-remove]", root).forEach((b) => b.addEventListener("click", () => {
    Store.update((s) => { s.children = s.children.filter((k) => k.id !== b.dataset.remove); });
    rerender();
  }));
  $("#add-kid", root).addEventListener("click", () => {
    const age = chipValues(root, "kid-age")[0];
    if (age == null) return toast("Pick an age first");
    const name = $("#kid-name", root).value.trim();
    Store.update((s) => { s.children.push({ id: uid(), name, age: Number(age) }); });
    rerender();
  });
}

// Needs picker (big tiles)
const NEED_OPTIONS = ["pushchair", "toilets", "babyChanging", "cafe", "parking", "playground", "dogs", "accessible"];
function needsPickerHTML(selected = Store.s.needs) {
  return `<div class="tiles">
    ${NEED_OPTIONS.map((n) => `<button type="button" class="tile" data-value="${n}" aria-pressed="${selected.includes(n)}">
      ${icon(FACILITIES[n].icon, 24)}<span>${FACILITIES[n].label}</span></button>`).join("")}
  </div>`;
}
function bindNeedsPicker(root, onChange) {
  $$(".tile", root).forEach((t) => t.addEventListener("click", () => {
    t.setAttribute("aria-pressed", t.getAttribute("aria-pressed") !== "true");
    onChange($$(".tile[aria-pressed='true']", root).map((x) => x.dataset.value));
  }));
}

// Location: once switched on, it is refreshed every time the app is opened,
// so places nearby follow the family wherever they are
function areaPickerHTML() {
  const on = !!Store.s.coords;
  return `
    <button type="button" class="btn ${on ? "btn-primary" : "btn-secondary"} full" id="use-location" ${on ? "aria-pressed=\"true\"" : ""}>
      ${icon(on ? "check" : "locate-fixed", 18)}${on ? "Using your location" : "Use my location"}
    </button>
    <p class="or">${on
      ? "We'll update this each time you open the app, so you always see places near where you are"
      : "Your location stays on this phone and is only used to show places near you"}</p>`;
}
function bindAreaPicker(root, rerender) {
  $("#use-location", root).addEventListener("click", () => {
    if (!navigator.geolocation) return toast("Location isn't available on this device");
    toast("Finding your location…");
    getPosition(
      (coords) => { Store.update((s) => { s.coords = coords; }); toast("Location set"); rerender(); },
      () => toast("Couldn't get your location. Allow location for this app in your phone's settings, then try again.")
    );
  });
}

function getPosition(ok, fail = () => {}) {
  if (!navigator.geolocation) return fail();
  navigator.geolocation.getCurrentPosition(
    (pos) => ok({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    fail,
    { timeout: 15000, maximumAge: 0 } // always a fresh position, not a saved one
  );
}

// Called when the app opens and whenever it comes back on screen
function refreshLocation() {
  if (!Store.s.coords) return; // only once the family has switched location on
  getPosition((coords) => {
    const old = Store.s.coords;
    const movedKm = distanceKm({ lat: coords.lat, lng: coords.lng });
    Store.update((s) => { s.coords = coords; });
    // Redraw the Explore list and map pins if they've moved noticeably
    if (old && movedKm > 1 && $("#explore-sheet") && !$(".sheet-wrap")) drawResults();
  });
}

// ---------- Family photo ----------
function avatarHTML(size = 44) {
  const s = Store.s;
  const inner = s.photo
    ? `<img src="${s.photo}" alt="" />`
    : s.familyName
      ? `<span class="avatar-initial">${esc(s.familyName.replace(/^the\s+/i, "").charAt(0).toUpperCase())}</span>`
      : icon("users", Math.round(size * 0.45));
  return `<span class="avatar" style="--size:${size}px">${inner}</span>`;
}

// Let the parent pick a photo, shrink it so it fits on the phone, and save it
function pickPhoto(onDone) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 240;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const side = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      Store.update((s) => { s.photo = c.toDataURL("image/jpeg", 0.85); });
      onDone();
    };
    img.onerror = () => toast("Sorry, that photo couldn't be used");
    img.src = url;
  });
  input.click();
}

// Fill in the bottom bar icons
$$("[data-icon]").forEach((el) => { el.innerHTML = icon(el.dataset.icon, 24); });
