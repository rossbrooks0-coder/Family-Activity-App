// Map behind the Explore list: a real map (several looks to choose from, drawn with Leaflet)
// with a pin for each place in the current Explore results
const MapView = { center: null, zoom: null, selected: null };
let leafletMap = null;
let pinLayer = null;
let tileLayer = null;

// The map looks a parent can choose between. The first four need no sign-up;
// the Mapbox ones only appear once a token is added in config.js.
const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
function mapStyles() {
  const list = [
    { id: "street", label: "Street", note: "OpenStreetMap",
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", opts: { maxZoom: 19, attribution: OSM_CREDIT } },
    { id: "light", label: "Light", note: "Clean and calm, by CARTO",
      url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
      opts: { maxZoom: 19, subdomains: "abcd", attribution: `${OSM_CREDIT} &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>` } },
    { id: "soft", label: "Soft", note: "Pale and minimal, by CARTO",
      url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      opts: { maxZoom: 19, subdomains: "abcd", attribution: `${OSM_CREDIT} &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>` } },
    { id: "outdoors", label: "Outdoors", note: "Parks, woods and paths, by Esri",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      opts: { maxZoom: 19, attribution: "Tiles &copy; Esri" } },
    { id: "classic", label: "Classic", note: "Road-atlas style, by Esri",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      opts: { maxZoom: 19, attribution: "Tiles &copy; Esri" } },
    { id: "terrain", label: "Terrain", note: "Hills and paths, by OpenTopoMap",
      url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      opts: { maxZoom: 17, subdomains: "abc", attribution: `${OSM_CREDIT}, <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a>` } },
    { id: "satellite", label: "Satellite", note: "Aerial photos, by Esri",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      opts: { maxZoom: 18, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" } },
  ];
  const token = (CONFIG.mapboxToken || "").trim();
  if (token) {
    const mb = (id, label, note, style) => ({
      id, label, note,
      url: `https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/512/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(token)}`,
      opts: { tileSize: 512, zoomOffset: -1, maxZoom: 20, attribution: '&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">Mapbox</a> ' + OSM_CREDIT },
    });
    list.push(
      mb("mapbox-streets", "Mapbox Streets", "Mapbox", "streets-v12"),
      mb("mapbox-outdoors", "Mapbox Outdoors", "Mapbox, good for walks", "outdoors-v12"),
      mb("mapbox-satellite", "Mapbox Satellite", "Mapbox", "satellite-streets-v12")
    );
  }
  return list;
}
const currentMapStyle = () => { const all = mapStyles(); return all.find((m) => m.id === Store.s.mapStyle) || all[0]; };
function applyMapStyle() {
  if (!leafletMap) return;
  if (tileLayer) leafletMap.removeLayer(tileLayer);
  const m = currentMapStyle();
  tileLayer = L.tileLayer(m.url, m.opts).addTo(leafletMap);
  tileLayer.bringToBack();
}
function openMapStyles() {
  const cur = currentMapStyle().id;
  openSheet("Map style", `
    <div class="sort-list">
      ${mapStyles().map((m) => `<button type="button" class="sort-option" data-style="${m.id}" aria-pressed="${m.id === cur}">
        ${icon("map", 22)}<span>${m.label}<small>${m.note}</small></span>
      </button>`).join("")}
    </div>`, (sheet) => {
    $$("[data-style]", sheet).forEach((b) => b.addEventListener("click", () => {
      Store.update((s) => { s.mapStyle = b.dataset.style; });
      $$("[data-style]", sheet).forEach((x) => x.setAttribute("aria-pressed", x === b));
      applyMapStyle();
    }));
  }, { close: false });
}

// Leaflet 1.9.4 (vendor/leaflet) is only loaded the first time the map is shown, so the list stays fast
let leafletLoading = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (leafletLoading) return leafletLoading;
  leafletLoading = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "vendor/leaflet/leaflet.css";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = "vendor/leaflet/leaflet.js";
    js.onload = resolve;
    js.onerror = () => { leafletLoading = null; js.remove(); reject(); };
    document.head.appendChild(js);
  });
  return leafletLoading;
}

const mapLayerHTML = () => `
  <div class="map-layer" id="map-layer">
    <div id="leaflet" class="leaflet-host" aria-label="Map of places"></div>
    <div class="map-status" id="map-status">Loading map…</div>
    <button class="map-layers" id="map-layers" aria-label="Change map style">${icon("layers", 20)}</button>
    <button class="map-locate" id="locate" aria-label="Show my location">${icon("locate-fixed", 20)}</button>
    <div class="map-card" id="map-card"></div>
  </div>`;

function bindMapLayer() {
  $("#map-layers").addEventListener("click", openMapStyles);
  $("#locate").addEventListener("click", () => {
    const go = () => leafletMap && Store.s.coords && leafletMap.setView([Store.s.coords.lat, Store.s.coords.lng], 11);
    if (Store.s.coords) return go();
    toast("Finding your location…");
    getPosition(
      (coords) => { Store.update((s) => { s.coords = coords; }); drawResults(); go(); },
      () => toast("Couldn't get your location. Allow location for this app in your phone's settings, then try again.")
    );
  });
}

// Called whenever the map is shown: loads Leaflet once and sets the map up in the current page
function ensureMap() {
  loadLeaflet()
    .then(() => {
      const host = $("#leaflet");
      if (!host) return;
      if (!leafletMap || leafletMap.getContainer() !== host) setUpMap(host);
      else leafletMap.invalidateSize();
    })
    .catch(() => {
      const s = $("#map-status");
      if (s) { s.hidden = false; s.textContent = "The map needs an internet connection. Try again when you're back online."; }
    });
}

function setUpMap(host) {
  if (leafletMap) { leafletMap.remove(); leafletMap = null; }
  $("#map-status").hidden = true;
  leafletMap = L.map(host, { zoomControl: false, attributionControl: false });
  L.control.attribution({ position: "topright", prefix: false }).addTo(leafletMap);
  tileLayer = null;
  applyMapStyle();
  pinLayer = L.layerGroup().addTo(leafletMap);

  const me = Store.s.coords;
  if (MapView.center) leafletMap.setView(MapView.center, MapView.zoom);
  else if (me) leafletMap.setView([me.lat, me.lng], 9);
  else leafletMap.fitBounds(L.latLngBounds(ACTIVITIES.map((a) => [a.lat, a.lng])), { padding: [40, 40] });

  leafletMap.on("moveend", () => {
    MapView.center = leafletMap.getCenter(); MapView.zoom = leafletMap.getZoom();
    if (MapView.selected) drawCards(); // the strip follows what's in view
  });
  leafletMap.on("click", () => selectPlace(null));
  drawPins(exploreResults());
  selectPlace(MapView.selected);
}

function drawPins(list) {
  if (!leafletMap || !pinLayer || leafletMap.getContainer() !== $("#leaflet")) return;
  pinLayer.clearLayers();
  const me = Store.s.coords;
  if (me) {
    L.circleMarker([me.lat, me.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#2f6c8c", fillOpacity: 1, interactive: false }).addTo(pinLayer);
  }
  if (MapView.selected && !list.some((a) => a.id === MapView.selected)) { MapView.selected = null; selectPlace(null, false); }
  list.forEach((a) => {
    const on = a.id === MapView.selected;
    L.marker([a.lat, a.lng], {
      title: a.name,
      zIndexOffset: on ? 1000 : 0,
      icon: L.divIcon({ className: `map-pin${on ? " on" : ""}`, html: icon(TYPES[a.type], 18), iconSize: [36, 36], iconAnchor: [18, 18] }),
    }).on("click", (e) => { L.DomEvent.stopPropagation(e); selectPlace(a.id); }).addTo(pinLayer);
  });
}

// Tapping a pin slides the search bar away and shows a strip of cards for the places in view,
// left to right as on the map; swiping the strip moves the highlight to the next pin
function selectPlace(id, redraw = true) {
  MapView.selected = id;
  const box = $("#map-card");
  if (!box) return;
  document.body.classList.toggle("map-card-open", !!byId(id));
  if (!byId(id)) { box.classList.remove("show"); if (redraw) drawPins(exploreResults()); return; }
  drawCards();
  box.classList.add("show");
  if (redraw) drawPins(exploreResults());
}

function drawCards() {
  const box = $("#map-card");
  const bounds = leafletMap && leafletMap.getBounds();
  const list = exploreResults()
    .filter((a) => a.id === MapView.selected || (bounds && bounds.contains([a.lat, a.lng])))
    .sort((a, b) => a.lng - b.lng);
  box.innerHTML = `<div class="map-cards" id="map-cards">${list.map((a) => {
    const dist = formatDistance(distanceKm(a));
    const saved = isSaved(a.id);
    return `<div class="map-place-wrap" data-id="${a.id}">
      <a class="map-place" href="#/activity/${a.id}">
        ${thumbHTML(TYPES[a.type])}
        <span class="row-text">
          <small>${esc(a.type)}</small>
          <strong>${esc(a.name)}</strong>
          <small>${esc(a.location)}${dist ? ` · ${dist}` : ""} · ${esc(a.duration)}</small>
        </span>
      </a>
      <button type="button" class="card-save map-save" data-save="${a.id}" aria-pressed="${saved}" aria-label="${saved ? "Remove " + esc(a.name) + " from saved" : "Save " + esc(a.name)}">${icon("heart", 20)}</button>
    </div>`;
  }).join("")}</div>`;
  const strip = $("#map-cards");
  const centre = (c) => c.offsetLeft + c.offsetWidth / 2;
  const on = strip.querySelector(`[data-id="${MapView.selected}"]`);
  if (on) strip.scrollLeft = centre(on) - strip.clientWidth / 2;
  let settle;
  strip.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const mid = strip.scrollLeft + strip.clientWidth / 2;
      const near = [...strip.children].reduce((a, b) => (Math.abs(centre(b) - mid) < Math.abs(centre(a) - mid) ? b : a));
      if (near.dataset.id !== MapView.selected) { MapView.selected = near.dataset.id; drawPins(exploreResults()); }
    }, 120);
  }, { passive: true });
}
