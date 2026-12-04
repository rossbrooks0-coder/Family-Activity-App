// Explore: search, type bar, sort and filters
const Explore = {
  q: "",
  type: "All",
  sort: "best",
  typeScroll: 0,
  listScroll: 0,   // where the list was scrolled to before showing the map
  mapMode: false,  // true when the list is slid down to show the map
  f: null,
  reset() {
    // maxMins / maxDist: null means any
    this.f = { age: "any", maxMins: null, maxDist: null, facilities: [], highlights: [], free: false, rainy: false };
  },
  activeCount(f = this.f) {
    return f.facilities.length + f.highlights.length + (f.age !== "any") + (f.maxMins != null) + (f.maxDist != null) + f.free + f.rainy;
  },
  // Choices are kept on the phone, so they stay until the parent clears them
  save() {
    Store.update((s) => { s.explore = { type: this.type, sort: this.sort, f: this.f }; });
  },
  load() {
    this.reset();
    const saved = Store.s.explore;
    if (!saved) return;
    if (saved.type === "All" || TYPES[saved.type]) this.type = saved.type;
    if (SORT_OPTIONS.some((o) => o.value === saved.sort)) this.sort = saved.sort;
    if (saved.f) this.f = { ...this.f, ...saved.f };
    this.f.facilities = (this.f.facilities || []).filter((x) => x !== "playground"); // Playground is a highlight now
  },
};

// Slider stops for the Filters panel (the last stop means "any")
const TIME_STOPS = [30, 45, 60, 90, 120, 180, null];
const DIST_STOPS = [1, 2, 5, 10, 15, 20, 30, 50, null];
const timeLabel = (m) => (m == null ? "Any length" : m < 60 ? `Up to ${m} mins` : `Up to ${m / 60 === Math.floor(m / 60) ? m / 60 : (m / 60).toFixed(1)} hr${m > 60 ? "s" : ""}`);
const distLabel = (d) => (d == null ? "Any distance" : `Within ${d} ${Store.s.units === "miles" ? (d === 1 ? "mile" : "miles") : "km"}`);
const SORT_OPTIONS = [
  { value: "best",     label: "Recommended",   icon: "sparkles" },
  { value: "nearest",  label: "Nearby",        icon: "navigation" },
  { value: "popular",  label: "Most popular",  icon: "star" },
  { value: "newest",   label: "Newly added",   icon: "calendar" },
];
Explore.load(); // after SORT_OPTIONS, which it checks the saved sort against

// state defaults to the current Explore choices; the Filters panel passes its unsaved choices to preview a count
function exploreResults(state = Explore) {
  const { q, f, sort, type } = state;
  const term = q.trim().toLowerCase();
  let list = ACTIVITIES.filter((a) => {
    if (term) {
      const hay = [a.name, a.location, a.type, a.description, ...a.highlights].join(" ").toLowerCase();
      if (!term.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    if (type !== "All" && a.type !== type) return false;
    if (f.age !== "any") {
      const g = AGE_GROUPS.find((x) => x.id === f.age);
      if (a.ageMax < g.min || a.ageMin > g.max) return false;
    }
    if (f.maxMins != null && a.durationMins > f.maxMins) return false;
    if (f.maxDist != null) {
      const km = distanceKm(a);
      if (km != null && km > unitToKm(f.maxDist)) return false;
    }
    if (f.facilities.some((x) => !a.facilities.includes(x))) return false;
    if (f.highlights.some((x) => !(a.features || []).includes(x))) return false;
    if (f.free && !a.free) return false;
    if (f.rainy && !a.rainy) return false;
    return true;
  });
  const sorters = {
    best: (a, b) => matchScore(b) - matchScore(a),
    nearest: (a, b) => (distanceKm(a) ?? 0) - (distanceKm(b) ?? 0),
    popular: (a, b) => b.popularity - a.popularity,
    // places are listed in data.js oldest first, so later ones are newer
    newest: (a, b) => ACTIVITIES.indexOf(b) - ACTIVITIES.indexOf(a),
  };
  return list.sort(sorters[sort]);
}

// Explore is a list sitting on top of a map. Tapping "Map" slides the list down
// until only its search bar shows, just above the bottom bar (#/map).
function renderExplore(mapMode = false) {
  UI.screen({
    tab: mapMode ? "map" : "explore",
    html: `
      ${mapLayerHTML()}
      <section class="explore-sheet" id="explore-sheet">
        <button class="sheet-grip" id="sheet-grip" aria-label="Show list" tabindex="-1"><span></span></button>
        <div class="search-wrap">
          <span class="search-icon">${icon("search", 18)}</span>
          <input id="search" class="input search" type="search" placeholder="Search" value="${esc(Explore.q)}" autocomplete="off" enterkeyhint="search" aria-label="Search" />
          <button class="search-filter" id="open-filters" aria-label="Filters">${icon("list-filter", 20)}</button>
        </div>
        ${typeRowHTML(Explore.type)}
        <div id="result-line"></div>
        <div id="results" aria-live="polite"></div>
      </section>`,
  });
  document.body.classList.add("explore-mode");
  bindMapLayer();

  const sheet = $("#explore-sheet");
  $("#sheet-grip").addEventListener("click", () => { location.hash = "#/"; });
  // The list follows your finger between its two positions: on the map, drag it up to get the list back;
  // at the top of the list, drag it down to reveal the map. Sideways drags are left for the activity bar.
  let start = null, move = 0, dragging = false, startTime = 0;
  const docked = (px) => `translateY(max(0px, calc(100% - var(--nav-space) - var(--peek) - ${px}px)))`;
  sheet.addEventListener("touchstart", (e) => {
    start = Explore.mapMode || sheet.scrollTop <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    move = 0; dragging = false; startTime = Date.now();
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (!start) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = start.y - e.touches[0].clientY; // positive = up
    move = Explore.mapMode ? dy : -dy; // distance towards the other position
    if (!dragging) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) { start = null; return; } // sideways: let the activity bar scroll
      if (Math.abs(dy) < 8) return;
      if (move < 0) { start = null; return; } // wrong way: let the list scroll normally
      dragging = true;
      sheet.classList.add("dragging");
      if (!Explore.mapMode) ensureMap(); // so the map is there as the list slides away
    }
    if (e.cancelable) e.preventDefault();
    sheet.style.transition = "none";
    sheet.style.transform = Explore.mapMode ? docked(Math.max(0, move)) : `translateY(${Math.max(0, move)}px)`;
  }, { passive: false });
  sheet.addEventListener("touchend", () => {
    if (!dragging) { start = null; return; }
    const fast = move / Math.max(1, Date.now() - startTime) > 0.5;
    const flip = move > window.innerHeight * 0.25 || (fast && move > 40);
    sheet.style.transition = "";
    sheet.style.transform = "";
    sheet.classList.remove("dragging");
    if (flip && Explore.mapMode) { Explore.listScroll = 0; setExploreMode(false); location.hash = "#/"; } // carries on up, Explore lights up
    else if (flip) { setExploreMode(true); location.hash = "#/map"; } // carries on down, Map lights up
    start = null; dragging = false;
  });
  // Typing a search brings the list back up, so the keyboard doesn't cover the docked bar
  $("#search").addEventListener("focus", () => { if (Explore.mapMode) location.hash = "#/"; });

  $("#search").addEventListener("input", (e) => { Explore.q = e.target.value; drawResults(); });
  $("#search").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("#open-filters").addEventListener("click", openFilters);

  // Type bar: only the results redraw, so the bar stays where it's scrolled to
  const typeRow = $(".type-row");
  typeRow.scrollLeft = Explore.typeScroll;
  typeRow.addEventListener("scroll", () => { Explore.typeScroll = typeRow.scrollLeft; }, { passive: true });
  $$("[data-type]").forEach((b) => b.addEventListener("click", () => {
    const was = Explore.type;
    Explore.type = b.dataset.type;
    $$("[data-type]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    // "All" is the default, so it only flashes its outline when you come back to it
    if (b.dataset.type === "All" && was !== "All") {
      b.classList.toggle("flash", false);
      void b.offsetWidth; // restart the animation
      b.classList.toggle("flash", true);
      b.addEventListener("animationend", () => b.classList.toggle("flash", false), { once: true });
    }
    drawResults();
  }));
  drawResults();
  if (mapMode) {
    sheet.scrollTop = 0;
    setExploreMode(true, false);
  } else {
    Explore.mapMode = false;
    sheet.scrollTop = Explore.listScroll;
  }
}

// Slide the list down to show the map, or back up again
function setExploreMode(map, animate = true) {
  const sheet = $("#explore-sheet");
  if (!sheet) return;
  if (map === Explore.mapMode && animate) return;
  if (map && !Explore.mapMode) Explore.listScroll = sheet.scrollTop;
  Explore.mapMode = map;
  document.body.classList.toggle("no-anim", !animate);
  if (map) sheet.scrollTo({ top: 0 });
  else if (MapView.selected) selectPlace(null);
  document.body.classList.toggle("explore-map", map);
  UI.setTab(map ? "map" : "explore");
  if (map) ensureMap();
  else {
    sheet.scrollTop = Explore.listScroll;
    if (document.activeElement && document.activeElement.id !== "search") document.activeElement.blur();
  }
  if (!animate) requestAnimationFrame(() => document.body.classList.remove("no-anim"));
}

function drawResults() {
  const list = exploreResults();
  // A chosen activity counts as a filter; "All" is the default so it doesn't
  const n = Explore.activeCount() + (Explore.type !== "All");
  const sort = SORT_OPTIONS.find((o) => o.value === Explore.sort) || SORT_OPTIONS[0];
  const one = list.length === 1;
  const noun = Explore.type !== "All" ? (one ? Explore.type : pluralType(Explore.type)).toLowerCase()
    : n ? (one ? "activity" : "activities")
    : (one ? "place" : "places");
  $("#open-filters").setAttribute("aria-label", n ? `Filters (${n} on)` : "Filters");
  Explore.save();
  $("#result-line").innerHTML = `
    <div class="result-line">
      <span class="result-count">${list.length} ${noun}${n ? ` · <button class="btn-link inline" id="clear-filters">Clear filters</button>` : ""}</span>
      <button class="sort-btn" id="open-sort" aria-haspopup="dialog">${sort.label}${icon("chevron-down", 16)}</button>
    </div>`;
  $("#open-sort").addEventListener("click", openSort);
  const clear = $("#clear-filters");
  if (clear) clear.addEventListener("click", () => { Explore.reset(); Explore.type = "All"; syncTypeBar(); drawResults(); });

  const box = $("#results");
  if (!list.length) {
    box.innerHTML = emptyHTML("search", "No places match", "Try another type, remove a filter or search for something else.");
  } else {
    let cards = $(".card-list", box);
    if (!cards) { box.innerHTML = `<div class="card-list"></div>`; cards = $(".card-list", box); }
    placeCards(cards, list);
  }
  drawPins(list);
}

// Keep the cards already on screen and only add, remove or reorder what changed,
// so photos don't reload (and flicker) each time a button is pressed
const cardCache = new Map(); // activity id -> { key, el }
function placeCards(container, list) {
  const wanted = list.map((a) => {
    const html = cardHTML(a);
    // the heart is kept up to date on the card itself, so it doesn't count as a change
    const key = html.replace(/ aria-pressed="(true|false)" aria-label="[^"]*"/, "");
    let hit = cardCache.get(a.id);
    if (!hit || hit.key !== key) {
      const tmp = document.createElement("div");
      tmp.innerHTML = html.trim();
      hit = { key, el: tmp.firstElementChild };
      hit.el.classList.add("card-new");
      cardCache.set(a.id, hit);
    } else {
      const heart = $("[data-save]", hit.el);
      if (heart) {
        const on = isSaved(a.id);
        heart.setAttribute("aria-pressed", on);
        heart.setAttribute("aria-label", on ? `Remove ${a.name} from saved` : `Save ${a.name}`);
      }
    }
    return hit.el;
  });
  const keep = new Set(wanted);
  [...container.children].forEach((el) => { if (!keep.has(el)) el.remove(); });
  // Only move a card if it isn't already in the right place
  wanted.forEach((el, i) => {
    if (container.children[i] !== el) container.insertBefore(el, container.children[i] || null);
  });
  // New cards fade in gently; once they've appeared they never fade again
  requestAnimationFrame(() => $$(".card-new", container).forEach((el) => {
    el.addEventListener("animationend", () => el.classList.remove("card-new"), { once: true });
  }));
}

// ---------- Sort panel ----------
function openSort() {
  const noLocation = !refPoint();
  openSheet("Sort", `
    <div class="sort-list">
      ${SORT_OPTIONS.map((o) => `<button type="button" class="sort-option" data-sort="${o.value}" aria-pressed="${o.value === Explore.sort}">
        ${icon(o.icon, 22)}<span>${o.label}${o.value === "nearest" && noLocation ? `<small>Turn on your location in Profile to use this</small>` : ""}</span>
      </button>`).join("")}
    </div>`, (sheet) => {
    // Picking an option re-sorts the list behind but leaves the panel open;
    // it closes by tapping outside or swiping it down
    $$("[data-sort]", sheet).forEach((b) => b.addEventListener("click", () => {
      Explore.sort = b.dataset.sort;
      $$("[data-sort]", sheet).forEach((x) => x.setAttribute("aria-pressed", x === b));
      drawResults();
    }));
  }, { close: false });
}

// ---------- Filters panel ----------
// A slider that steps through a list of values; the last stop means "any"
function sliderHTML(name, title, stops, value, label, disabled = false) {
  const i = stops.indexOf(value) === -1 ? stops.length - 1 : stops.indexOf(value);
  return `
    <div class="slider-field${disabled ? " disabled" : ""}">
      <div class="slider-head"><h3 class="field-label">${title}</h3><span class="slider-value" id="${name}-value">${label(stops[i])}</span></div>
      <input type="range" class="slider" id="${name}" min="0" max="${stops.length - 1}" step="1" value="${i}" ${disabled ? "disabled" : ""} aria-label="${title}" />
    </div>`;
}
function bindSlider(root, name, stops, label) {
  const input = $("#" + name, root);
  const paint = () => {
    $("#" + name + "-value", root).textContent = label(stops[input.value]);
    input.style.setProperty("--fill", `${(input.value / input.max) * 100}%`);
  };
  input.addEventListener("input", paint);
  paint();
  return () => stops[input.value];
}

function openFilters() {
  const f = Explore.f;
  const hasRef = !!refPoint();
  const activities = [{ value: "All", label: "All", icon: "layout-grid" }, ...Object.keys(TYPES).map((t) => ({ value: t, label: pluralType(t), icon: TYPES[t] }))];
  const highlights = Object.entries(HIGHLIGHTS).map(([value, h]) => ({ value, label: h.label, icon: h.icon }));
  const body = `
    <h3 class="field-label">Activity</h3>
    ${chipGroup("type", activities, [Explore.type], { multi: false })}

    <h3 class="field-label">Highlights</h3>
    ${chipGroup("highlights", highlights, f.highlights)}

    <h3 class="field-label">Suitable for age</h3>
    ${chipGroup("age", AGE_GROUPS.map((g) => ({ value: g.id, label: g.label })), [f.age], { multi: false })}

    ${sliderHTML("time", "Activity duration", TIME_STOPS, f.maxMins, timeLabel)}

    ${sliderHTML("dist", "Distance from my location", DIST_STOPS, hasRef ? f.maxDist : null, distLabel, !hasRef)}
    ${hasRef ? "" : `<p class="muted small-text">Turn on your location in Profile to filter by distance</p>`}

    <h3 class="field-label">Facilities</h3>
    ${chipGroup("facilities", facilityOptions().filter((o) => o.value !== "playground"), f.facilities)}

    <h3 class="field-label">Other</h3>
    ${chipGroup("other", [{ value: "free", label: "Free only" }, { value: "rainy", label: "Good on rainy days", icon: "cloud-rain" }], [f.free && "free", f.rainy && "rainy"].filter(Boolean))}

    <div class="sheet-actions single">
      <button class="btn btn-primary" id="f-apply">Show results</button>
    </div>`;

  openSheet("Filters", body, (sheet) => {
    bindChipGroups(sheet);
    const time = bindSlider(sheet, "time", TIME_STOPS, timeLabel);
    const dist = bindSlider(sheet, "dist", DIST_STOPS, distLabel);
    // "Clear" sits where the X was, and only shows once something is picked
    $(".sheet-head", sheet).insertAdjacentHTML("beforeend", `<button class="btn-link sheet-clear" id="f-clear" hidden>Clear</button>`);
    const clearBtn = $("#f-clear", sheet);
    clearBtn.addEventListener("click", () => {
      // Put every control back to its default…
      $$(".chip-wrap", sheet).forEach((g) => {
        const single = g.dataset.multi !== "true";
        $$(".chip", g).forEach((c, i) => c.setAttribute("aria-pressed", single && i === 0));
      });
      $$(".slider", sheet).forEach((r) => { r.value = r.max; r.dispatchEvent(new Event("input", { bubbles: true })); });
      // …and clear the applied filters too
      Explore.reset();
      Explore.type = "All";
      syncTypeBar();
      drawResults();
      preview();
    });
    // What's picked in the panel right now (not applied until "See …" is tapped)
    const read = () => {
      const other = chipValues(sheet, "other");
      return {
        type: chipValues(sheet, "type")[0] || "All",
        f: {
          age: chipValues(sheet, "age")[0] || "any",
          maxMins: time(),
          maxDist: hasRef ? dist() : null,
          facilities: chipValues(sheet, "facilities"),
          highlights: chipValues(sheet, "highlights"),
          free: other.includes("free"),
          rainy: other.includes("rainy"),
        },
      };
    };
    // The button says how many will show, e.g. "See 4 activities" or "See 2 trails"
    const apply = $("#f-apply", sheet);
    const preview = () => {
      const { type, f } = read();
      const any = Explore.activeCount(f) > 0 || type !== "All";
      clearBtn.hidden = !any;
      if (!any) { apply.textContent = "Show results"; return; }
      const count = exploreResults({ q: Explore.q, sort: Explore.sort, type, f }).length;
      const noun = type === "All" ? (count === 1 ? "activity" : "activities") : (count === 1 ? type : pluralType(type)).toLowerCase();
      apply.textContent = `See ${count} ${noun}`;
    };
    sheet.addEventListener("change", preview);
    sheet.addEventListener("input", preview);
    preview();

    apply.addEventListener("click", () => {
      const picked = read();
      Explore.type = picked.type;
      Explore.f = picked.f;
      closeSheet();
      syncTypeBar();
      drawResults();
    });
  }, { close: false });
}

// Keep the activity bar in step when the type is changed from the Filters panel
function syncTypeBar() {
  $$(".type-row [data-type]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.type === Explore.type));
  const on = $(".type-row [aria-pressed='true']");
  if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
}
