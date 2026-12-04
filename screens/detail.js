// Activity detail page
function renderDetail(id) {
  const a = byId(id);
  if (!a) return renderNotFound();
  const dist = formatDistance(distanceKm(a));
  const avg = a.reviews.reduce((t, r) => t + r.rating, 0) / (a.reviews.length || 1);
  // Good to know: how hilly it is, read from the description of the path (1 flat, 2 gentle, 3 steep)
  const hill = /steep/i.test(a.terrain.steepness) ? 3 : /gentle|ups|steps/i.test(a.terrain.steepness) ? 2 : 1;
  const tile = (ic, label, value, note = "", extra = "") =>
    `<div class="gk-tile"><span class="gk-ic">${icon(ic, 20)}</span><small>${label}</small><strong>${value}</strong>${note ? `<span class="gk-note">${note}</span>` : ""}${extra}</div>`;
  // How the place suits each of your children: a small family panel, not just tags
  const kids = Store.s.children;
  const words = ["", "one", "two", "three", "four", "five"];
  const kidsFit = kids.length ? (() => {
    const fits = kids.map((c) => ({ c, ok: ageOk(a, c.age) }));
    const yes = fits.filter((f) => f.ok), no = fits.filter((f) => !f.ok);
    const name = (c) => esc(c.name || "Your child");
    const join = (arr) => arr.length < 2 ? arr.join("") : arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
    const title = !no.length
      ? (kids.length === 1 ? `A good fit for ${name(kids[0])}` : kids.length === 2 ? "A good fit for both of yours" : `A good fit for all ${words[kids.length] || kids.length} of yours`)
      : yes.length ? `A good fit for ${join(yes.map((f) => name(f.c)))}`
      : "Not ideal for your children";
    const why = no.every((f) => f.c.age < a.ageMin) ? " a little young" : no.every((f) => f.c.age > a.ageMax) ? " a little old" : " outside the age range";
    const note = !no.length
      ? kids.map((c) => `${name(c)} ${ageLabel(c.age).toLowerCase()}`).join(" · ")
      : yes.length
        ? join(no.map((f) => name(f.c))) + (no.length > 1 ? " are" : " is") + why + ` (ages ${a.ageMin}–${a.ageMax})`
        : `Best for ages ${a.ageMin}–${a.ageMax}`;
    return `
      <div class="pd-family${yes.length ? "" : " none"}">
        <span class="pd-faces">${fits.map((f, i) => `
          <span class="pd-face t${i % 4}${f.ok ? "" : " no"}">${esc((f.c.name || "?").charAt(0).toUpperCase())}<i>${icon(f.ok ? "check" : "x", 10)}</i></span>`).join("")}
        </span>
        <span class="pd-family-text"><strong>${title}</strong><small>${note}</small></span>
      </div>`;
  })() : "";
  const row = (ic, title, text, extra = "") =>
    `<div class="row">${icon(ic, 18)}<span class="row-text"><strong>${title}</strong>${text ? `<small>${text}</small>` : ""}${extra}</span></div>`;
  const photos = photosFor(a);
  const ages = a.ageMin === 0 && a.ageMax >= 12 ? "0–12" : `${a.ageMin}–${a.ageMax}`;
  // Only show a length when the place has one (some are play parks rather than walks)
  const len = /^\d/.test(a.distance) ? a.distance.match(/^[\d.]+\s*\w+/)[0] : "";
  const lenNote = len ? (/loop|circular/i.test(a.distance) ? "Loop" : "Length") : "";
  const stats = [
    [a.duration, "Time"],
    [ages, "Ages"],
    [a.free ? "Free" : "Paid", "Cost"],
    ...(len ? [[len, lenNote]] : []),
  ];
  const have = Object.keys(FACILITIES).filter((k) => a.facilities.includes(k));
  const missing = Object.keys(FACILITIES).filter((k) => !a.facilities.includes(k));
  const section = (title, body, extra = "") => `<section class="pd-section"><div class="pd-head"><h2>${title}</h2>${extra}</div>${body}</section>`;

  UI.screen({
    tab: "",
    nav: false,
    html: `
      <article class="detail">
        <div class="pd-hero">
          <div class="gallery" aria-label="Photos">
            ${photos.map((src, i) => `<img class="gallery-photo" src="${src}" alt="Photo ${i + 1} of ${esc(a.name)}"${i ? ' loading="lazy"' : ""} decoding="async">`).join("")}
          </div>
          ${photos.length > 1 ? `<div class="gallery-dots" aria-hidden="true">${photos.map((_, i) => `<span${i ? "" : ' class="on"'}></span>`).join("")}</div>` : ""}
          <div class="pd-float">
            <button class="glass-btn" id="back" data-fallback="#/" aria-label="Back">${icon("arrow-left", 20)}</button>
            <span class="spacer"></span>
            <button class="glass-btn" id="share" aria-label="Share">${icon("share-2", 20)}</button>
            <button class="glass-btn" id="save-top" aria-pressed="${isSaved(a.id)}" aria-label="Save">${icon("heart", 20)}</button>
          </div>
        </div>

        <div class="pd-body">
          <h1 class="detail-title">${esc(a.name)}</h1>
          <p class="pd-meta">
            ${a.reviews.length ? `<span class="pd-rating">${icon("star", 15)}${avg.toFixed(1)}</span><i>·</i>` : ""}
            <span>${esc(a.type)}</span><i>·</i>
            <span>${esc(a.location)}${dist ? `, ${dist} away` : ""}</span>
          </p>

          <dl class="pd-stats" style="--cols:${stats.length}">
            ${stats.map(([v, l]) => `<div><dd>${esc(v)}</dd><dt>${l}</dt></div>`).join("")}
          </dl>
          ${kidsFit}

          <div class="pd-about">
            <p class="prose clamp" id="about">${esc(a.description)}</p>
            <button class="btn-link inline" id="more" hidden>Show more</button>
          </div>

          ${section("Kids will love", `<ul class="pd-list">${a.highlights.map((h) => `<li>${icon("sparkles", 18)}<span>${esc(h)}</span></li>`).join("")}</ul>`)}

          ${section("Facilities", `
            <div class="pd-chips">${[...have, ...missing].map((k) => {
              const on = have.includes(k);
              return `<span class="pd-chip${on ? "" : " off"}">${icon(FACILITIES[k].icon, 16)}${FACILITIES[k].label}<span class="sr-only">${on ? "" : ", not available"}</span></span>`;
            }).join("")}</div>`)}

          ${section("Good to know", `
            <div class="gk-seasons" aria-label="Best seasons">
              ${Object.keys(SEASONS).map((k) => {
                const on = a.seasons.includes(k);
                return `<span class="gk-season${on ? " on" : ""}">${icon(SEASONS[k].icon, 22)}<small>${SEASONS[k].label}</small><span class="sr-only">${on ? ", a good time to go" : ""}</span></span>`;
              }).join("")}
            </div>
            <div class="gk-grid">
              ${tile(a.rainy ? "cloud-rain" : "sun", "Weather", a.rainy ? "Good when wet" : "Best when dry")}
              ${tile("mountain", "Elevation", ["Flat", "Gentle", "Steep"][hill - 1], esc(a.terrain.steepness),
                `<span class="gk-meter" aria-hidden="true">${[1, 2, 3].map((n) => `<i class="${n <= hill ? "on" : ""}" style="height:${4 + n * 4}px"></i>`).join("")}</span>`)}
              ${tile("route", "Surface", esc(a.terrain.surface))}
              ${tile("baby", "Aged 0–3", esc(a.terrain.best))}
            </div>`)}

          ${section("Opening and cost", `
            <div class="list-card">
              ${row("clock", "Opening", esc(a.opening))}
              ${row("banknote", "Cost", esc(a.price))}
            </div>`)}

          ${section("Getting there", `
            <div class="list-card">
              ${row("square-parking", "Parking", esc(a.gettingThere.parking))}
              ${row("bus", "Public transport", esc(a.gettingThere.transport))}
            </div>`)}

          ${section("Reviews", `
            ${a.reviews.length ? `<div class="pd-score"><strong>${avg.toFixed(1)}</strong><span><span class="stars" aria-hidden="true">${stars(avg)}</span><small>${a.reviews.length} review${a.reviews.length === 1 ? "" : "s"} from parents</small></span></div>` : ""}
            <div class="reviews">
              ${a.reviews.map((r) => `
                <figure class="review">
                  <figcaption><span><strong>${esc(r.name)}</strong> · ${esc(r.family)}</span><span class="stars" aria-label="${r.rating} out of 5">${stars(r.rating)}</span></figcaption>
                  <blockquote>${esc(r.text)}</blockquote>
                </figure>`).join("")}
              <button class="btn btn-secondary full" id="write-review">${icon("pencil", 18)}Write a review</button>
            </div>`)}

          <div class="been-box">
            <div id="visit-info"></div>
            <button class="btn btn-primary full" id="been">${icon("circle-check", 18)}We've been here</button>
          </div>
        </div>
      </article>
      <div class="pd-actions">
        <a class="pill-btn primary" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.name + ", " + a.location + ", Scotland")}" target="_blank" rel="noopener">${icon("navigation", 18)}Directions</a>
        <button class="pill-btn" id="save" aria-pressed="${isSaved(a.id)}"></button>
      </div>`,
  });
  document.body.classList.add("detail-mode");
  $("#back").addEventListener("click", () => goBack("#/"));

  // About: a few lines, with Show more if there's more to read
  const about = $("#about"), more = $("#more");
  if (about.scrollHeight > about.clientHeight + 2) {
    more.hidden = false;
    more.addEventListener("click", () => {
      const open = about.classList.toggle("clamp") === false;
      more.textContent = open ? "Show less" : "Show more";
    });
  }

  // Gallery dots follow your finger as the photos slide
  followDots($(".gallery"), $$(".gallery-dots span"));

  // Save: the heart on the photo and the Save button stay in step
  const saveBtn = $("#save"), saveTop = $("#save-top");
  const drawSave = () => {
    const on = isSaved(a.id);
    saveBtn.setAttribute("aria-pressed", on);
    saveBtn.innerHTML = `${icon("heart", 18)}${on ? "Saved" : "Save"}`;
    saveTop.setAttribute("aria-pressed", on);
    saveTop.setAttribute("aria-label", on ? "Remove from saved" : "Save");
  };
  drawSave();
  const flip = () => { const on = toggleSaved(a.id); drawSave(); toast(on ? "Saved" : "Removed from saved"); };
  saveBtn.addEventListener("click", flip);
  saveTop.addEventListener("click", flip);

  // Share
  $("#share").addEventListener("click", async () => {
    const data = { title: a.name, text: `${a.name}, ${a.location}. Found on ${CONFIG.appName}`, url: location.href };
    if (navigator.share) { try { await navigator.share(data); } catch {} }
    else { try { await navigator.clipboard.writeText(location.href); toast("Link copied"); } catch { toast("Couldn't share on this device"); } }
  });


  $("#write-review").addEventListener("click", () => toast("Reviews are coming soon"));

  // Visits & badges
  const drawVisits = () => {
    const v = visitsFor(a.id);
    $("#visit-info").innerHTML = v.length
      ? `<p class="visited">${icon("circle-check", 18)}Visited ${v.length === 1 ? "once" : v.length + " times"}, last on ${new Date(v[v.length - 1].date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>`
      : `<p class="been-note">Been here? Mark your visit to collect badges</p>`;
  };
  drawVisits();
  $("#been").addEventListener("click", () => {
    const before = earnedBadges().map((b) => b.id);
    Store.update((s) => { s.visits.push({ id: a.id, date: new Date().toISOString() }); });
    const fresh = earnedBadges().filter((b) => !before.includes(b.id));
    drawVisits();
    if (fresh.length) showBadgeCelebration(fresh);
    else toast("Visit added");
  });
}

function showBadgeCelebration(badges) {
  openSheet(badges.length > 1 ? "New badges" : "New badge", `
    <div class="celebrate">
      ${badges.map((b) => `<div class="badge-big">${badgeHTML(b, true, 96)}<strong>${b.name}</strong><small>${b.desc}</small></div>`).join("")}
      <p class="muted small-text">See all your badges in Saved, under Been there</p>
      <button class="btn btn-primary full" data-close-sheet>Done</button>
    </div>`, (sheet) => $("[data-close-sheet]", sheet).addEventListener("click", closeSheet));
}

// Add-to-list panel
function openListPicker(activityId) {
  const draw = () => {
    const lists = Store.s.lists;
    return `
      ${lists.length ? `<div class="choice-list">${lists.map((l) => `
        <button type="button" class="choice" data-list="${l.id}" aria-pressed="${l.items.includes(activityId)}">
          <span>${esc(l.name)} <span class="muted">${l.items.length}</span></span>${icon("check", 18)}
        </button>`).join("")}</div>` : `<p class="sheet-note">You haven't made any lists yet</p>`}
      <form class="new-list" id="new-list">
        <input class="input" id="new-list-name" placeholder="New list, e.g. Summer holidays" maxlength="40" aria-label="New list name" />
        <button class="btn btn-primary" type="submit">Create</button>
      </form>`;
  };
  openSheet("Add to a list", `<div id="list-picker">${draw()}</div>`, (sheet) => {
    const box = $("#list-picker", sheet);
    const bind = () => {
      $$("[data-list]", box).forEach((b) => b.addEventListener("click", () => {
        Store.update((s) => {
          const l = s.lists.find((x) => x.id === b.dataset.list);
          l.items = l.items.includes(activityId) ? l.items.filter((x) => x !== activityId) : [...l.items, activityId];
        });
        box.innerHTML = draw(); bind();
      }));
      $("#new-list", box).addEventListener("submit", (e) => {
        e.preventDefault();
        const name = $("#new-list-name", box).value.trim();
        if (!name) return toast("Give your list a name");
        Store.update((s) => { s.lists.push({ id: uid(), name, items: [activityId] }); });
        toast(`Added to ${name}`);
        box.innerHTML = draw(); bind();
      });
    };
    bind();
  });
}
