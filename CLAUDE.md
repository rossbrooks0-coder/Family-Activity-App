# Little Explorers

A phone-first web app (installable PWA) that helps parents in Scotland find family days out for children aged 0–12. Plain HTML, CSS and JavaScript: **no build step, no package.json**. The files are served as they are.

## Working with the owner

- The owner is not a developer. Explain changes in plain language, in terms of what they'll see on their phone.
- They preview on their phone through GitHub Pages, which serves the branch **`claude/amazing-noether-y4sz6f`**. The owner has approved pushing every change there as well as to the session's own branch. Use `/ship` to do this.
- After shipping, remind them to close and reopen the app so the phone picks up the new version.

## Rules for every change

1. **Bump the offline copy.** `sw.js` has `const CACHE = "little-explorers-vNN"`. It must go up by one in every shipped change, or phones keep the old app. A hook (`.claude/hooks/bump-sw-cache.sh`) does this automatically after edits; `/ship` double-checks.
2. **New files** the app loads must be added to the `FILES` list in `sw.js` and a `<script>` tag in `index.html`.
3. **Check it in a browser** with `/check-app` before shipping. Playwright and Chromium are pre-installed in cloud sessions.
4. Place data in `data.js` is **placeholder** (made-up places, reviews, highlights). Say so when adding to it.

## Layout

| File | What it does |
| --- | --- |
| `index.html` | Page shell, bottom icon bar, script tags |
| `app.js` | Router (`#/`, `#/map`, `#/activity/<id>`, `#/saved`, `#/profile`…) |
| `store.js` | Everything saved on the phone (localStorage), distance and scoring helpers |
| `ui.js` | Shared pieces: cards, sheets (`openSheet`), chips, type bar, location |
| `data.js` | Facilities, highlights, types, places, badges, FAQ |
| `icons.js` | Lucide line icons as inline SVG (`icon("name", size)`) |
| `screens/explore.js` | Explore list, search, activity bar, sort and filter sheets |
| `screens/map.js` | Leaflet map behind the Explore list (`#/map` slides the list down) |
| `screens/*.js` | Other screens: welcome, detail, saved, suggest, profile |
| `vendor/leaflet/` | Leaflet 1.9.4, bundled (BSD-2 licence) |
| `sw.js` | Offline copy (service worker) |

## Design conventions

- Controls are fully rounded pills/circles; cards and panels keep soft corners.
- Selected buttons keep their normal beige fill and gain a **black outline** (not a solid fill). Exception: the "All" activity button only flashes its outline when you come back to it.
- No grey outlines on resting controls; soft beige fills instead.
- The bottom bar is a floating pill of icons only (Explore, Map, Saved, Profile).
- Copy is calm and plain: sentence case, no exclamation marks.
- Explore choices (activity, sort, filters) are saved on the phone and only cleared by the user.
