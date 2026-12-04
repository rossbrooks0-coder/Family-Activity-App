// Smoke test for Little Explorers. Usage: node check-app.js <project dir> [screenshot dir]
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const root = path.resolve(process.argv[2] || ".");
const shots = path.resolve(process.argv[3] || path.join(require("os").tmpdir(), "check-app-shots"));
fs.mkdirSync(shots, { recursive: true });
const base = "file://" + path.join(root, "index.html");

let failures = 0;
const check = (ok, what, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true,
    permissions: ["geolocation"], geolocation: { latitude: 55.86, longitude: -4.25 }, // Glasgow
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const shot = (name) => p.screenshot({ path: path.join(shots, name + ".png") });
  const count = async () => (await p.textContent(".result-count")).replace(/\s+/g, " ").trim();
  const tab = () => p.$eval(".bottom-nav a.active", (a) => a.dataset.tab);

  // Drag on the docked list with simulated touches (dy > 0 = up)
  const drag = (dy) => p.evaluate(async (dy) => {
    const el = document.querySelector("#search"), r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const t = (yy) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
    const wait = () => new Promise((res) => setTimeout(res, 30));
    el.dispatchEvent(new TouchEvent("touchstart", { touches: [t(y)], bubbles: true, cancelable: true }));
    for (let i = 1; i <= 12; i++) { await wait(); el.dispatchEvent(new TouchEvent("touchmove", { touches: [t(y - dy * i / 12)], bubbles: true, cancelable: true })); }
    el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [t(y - dy)], bubbles: true, cancelable: true }));
  }, dy);

  try {
    // ---- First visit: welcome screens ----
    await p.goto(base);
    await p.evaluate(() => localStorage.clear());
    await p.reload(); await p.waitForTimeout(300);
    check(await p.locator("#skip").count() === 1, "first visit shows the welcome screen");
    await shot("01-welcome");
    await p.click("#start"); await p.click("#next"); await p.click("#next");
    await p.click("#use-location"); await p.waitForTimeout(500);
    check((await p.textContent("#use-location")).includes("Using your location"), "location can be switched on in setup");
    await p.click("#next"); await p.waitForTimeout(300);
    check(await p.locator("#search").count() === 1, "finishing setup opens Explore");

    // ---- Explore ----
    const total = await p.evaluate(() => ACTIVITIES.length);
    check((await count()) === `${total} places`, "Explore lists every place", await count());
    check(await tab() === "explore", "Explore icon is lit");
    await shot("02-explore");

    await p.click('.type-row [data-type="Walk"]'); await p.waitForTimeout(150);
    check(/walks? · Clear filters/.test(await count()), "choosing Walks filters and shows Clear filters", await count());
    await p.click('.type-row [data-type="All"]'); await p.waitForTimeout(150);
    check((await count()) === `${total} places`, "All brings every place back");

    // ---- Filters ----
    await p.click("#open-filters"); await p.waitForTimeout(400);
    check(await p.locator(".sheet [data-close]").count() === 0, "Filters has no X");
    check(!(await p.isVisible("#f-clear")), "Clear is hidden until something is picked");
    await p.click('.sheet [data-group="highlights"] [data-value="wildlife"]');
    const label = await p.textContent("#f-apply");
    check(/^See \d+ activit/.test(label) && (await p.isVisible("#f-clear")), "button previews the count and Clear appears", label);
    await shot("03-filters");
    await p.click("#f-apply"); await p.waitForTimeout(300);
    const n = label.match(/\d+/)[0];
    check((await count()).startsWith(`${n} activit`), "list matches the previewed count", await count());

    // ---- Sort ----
    await p.click("#open-sort"); await p.waitForTimeout(400);
    await p.click('[data-sort="popular"]'); await p.waitForTimeout(200);
    check(await p.locator(".sheet-wrap").count() === 1, "Sort stays open after picking");
    check((await p.textContent("#open-sort")).includes("Most popular"), "sort label updates");
    await p.mouse.click(195, 100); await p.waitForTimeout(400);
    check(await p.locator(".sheet-wrap").count() === 0, "tapping outside closes Sort");

    // ---- Choices are remembered ----
    await p.reload(); await p.waitForTimeout(400);
    check((await count()).startsWith(`${n} activit`), "filters survive closing and reopening the app");
    await p.click("#clear-filters"); await p.waitForTimeout(200);
    check((await count()) === `${total} places`, "Clear filters resets the list");

    // ---- Saving ----
    const heart = p.locator(".card-save").first();
    await heart.click(); await p.waitForTimeout(200);
    check(await heart.getAttribute("aria-pressed") === "true" && (await p.evaluate(() => location.hash)) === "#/", "heart saves without leaving Explore");

    // ---- Card photos ----
    const shown = await p.evaluate(() => { const i = document.querySelector(".card-photos img"); return i && i.complete && i.naturalWidth > 0; });
    check(shown, "card shows a photo");
    await p.evaluate(() => { const s = document.querySelector(".card-photos"); s.scrollLeft = s.clientWidth; });
    await p.waitForTimeout(400);
    const dot = await p.evaluate(() => [...document.querySelectorAll(".card")[0].querySelectorAll(".card-dots i")].findIndex((d) => d.classList.contains("on")));
    check(dot === 1, "swiping a card's photos moves its dots", `dot ${dot + 1} lit`);

    // ---- Map ----
    await p.click('.bottom-nav a[data-tab="map"]'); await p.waitForTimeout(1500);
    const pins = await p.locator(".map-pin").count();
    check(pins === total, "map shows a pin for every place", `${pins} pins`);
    check(await tab() === "map", "Map icon is lit");
    const docked = await p.evaluate(() => Math.round(document.querySelector("#search").getBoundingClientRect().top));
    check(docked > 500, "list docks at the bottom with the search bar showing", `search at ${docked}px`);
    await shot("04-map");
    const pin = p.locator(".map-pin").first();
    if (await pin.isVisible()) {
      await p.locator('.map-pin[title="Riverside Meadows Park"]').click(); await p.waitForTimeout(400);
      check(await p.isVisible("#map-card .map-place"), "tapping a pin shows its card");
      check(await p.locator("#map-card .map-photo").count() > 0, "map cards show a photo");
      await p.waitForTimeout(400);
      check(await p.$eval("#explore-sheet .search-wrap", (e) => getComputedStyle(e).opacity) === "0", "the search bar slides away while a card is open");
      const strip = await p.evaluate(() => {
        const b = leafletMap.getBounds();
        const inView = exploreResults().filter((a) => b.contains([a.lat, a.lng])).length;
        const cards = [...document.querySelectorAll(".map-place-wrap")].map((c) => c.dataset.id);
        return { inView, cards };
      });
      check(strip.cards.length === strip.inView && strip.cards.includes("riverside-meadows"), "the card strip holds exactly the places in view", `${strip.cards.length} cards, ${strip.inView} in view`);
      if (strip.cards.length > 1) {
        const other = strip.cards.find((id) => id !== "riverside-meadows");
        await p.evaluate((id) => { const s = document.querySelector("#map-cards"), c = s.querySelector(`[data-id="${id}"]`); s.scrollLeft = c.offsetLeft + c.offsetWidth / 2 - s.clientWidth / 2; }, other);
        await p.waitForTimeout(500);
        check(await p.evaluate(() => MapView.selected) === other && await p.locator(".map-pin.on").count() === 1, "swiping the strip moves the highlight to that place's pin");
      }
      await p.mouse.click(30, 300); await p.waitForTimeout(500);
      check(!(await p.evaluate(() => document.body.classList.contains("map-card-open"))) && await p.$eval("#explore-sheet .search-wrap", (e) => getComputedStyle(e).opacity) === "1", "tapping the map closes the cards and brings the search bar back");
    }
    // map style picker: the three Mapbox looks, and the choice is remembered
    await p.click("#map-layers"); await p.waitForTimeout(500);
    check(await p.locator("[data-style]").count() === 3 && (await p.locator("[data-style^=mapbox]").count()) === 3, "map style picker offers the three Mapbox looks");
    await p.click("[data-style=mapbox-satellite]"); await p.waitForTimeout(300);
    check(await p.evaluate(() => Store.s.mapStyle === "mapbox-satellite" && tileLayer._url.includes("satellite-streets")), "choosing Satellite switches the map and is remembered");
    await p.click("[data-style=mapbox-streets]"); await p.mouse.click(30, 100); await p.waitForTimeout(500);
    await drag(80); await p.waitForTimeout(700);
    check(await p.evaluate(() => document.body.classList.contains("explore-map")), "a short drag springs back to the map");
    await drag(300); await p.waitForTimeout(800);
    check(await tab() === "explore", "dragging the list up returns to Explore");
    await drag(-60); await p.waitForTimeout(700);
    check(await tab() === "explore", "a short drag down at the top of Explore springs back");
    await drag(-300); await p.waitForTimeout(800);
    check(await tab() === "map" && (await p.evaluate(() => location.hash)) === "#/map", "dragging Explore down reveals the map");
    await p.evaluate(() => { location.hash = "#/"; }); await p.waitForTimeout(700);
    await p.evaluate(() => { document.querySelector("#explore-sheet").scrollTop = 400; });
    await drag(-300); await p.waitForTimeout(700);
    check(await tab() === "explore", "dragging down mid-list scrolls instead of opening the map");

    // ---- Other pages ----
    await p.goto(base + "#/activity/" + (await p.evaluate(() => ACTIVITIES[0].id))); await p.waitForTimeout(300);
    const placeName = await p.evaluate(() => ACTIVITIES[0].name);
    check((await p.textContent("#app")).includes(placeName), "a place page opens", placeName);
    check(await p.evaluate(() => { const i = document.querySelector(".gallery-photo"); return !!i && i.complete && i.naturalWidth > 0; }), "place page shows photos");
    check(await p.isVisible(".pd-actions") && !(await p.isVisible(".bottom-nav")), "place page shows its action bar instead of the icon bar");
    await p.click("#save-top");
    check((await p.textContent("#save")).includes("Saved"), "heart on the photo saves the place");
    await p.click("#save-top");
    await shot("05-place");
    await p.click("#back"); await p.waitForTimeout(400);
    check(await p.isVisible(".bottom-nav"), "Back leaves the place page and the icon bar returns");
    await p.goto(base + "#/saved"); await p.waitForTimeout(300);
    check(await p.locator(".card-list .card").count() >= 1, "Saved shows the saved place");
    await p.click('.bottom-nav a[data-tab="profile"]'); await p.waitForTimeout(300);
    check(await tab() === "profile", "Profile opens from the bottom bar");
  } catch (e) {
    check(false, "test run stopped early", e.message.split("\n")[0]);
  }

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(`\n${failures ? failures + " check(s) failed" : "All checks passed"}. Screenshots: ${shots}`);
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
