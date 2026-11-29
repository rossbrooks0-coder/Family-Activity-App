// Map behind the Explore list: a real street map (OpenStreetMap, drawn with Leaflet)
// with a pin for each place in the current Explore results
const MapView = { center: null, zoom: null, selected: null };
let leafletMap = null;
let pinLayer = null;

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
    <button class="map-locate" id="locate" aria-label="Show my location">${icon("locate-fixed", 20)}</button>
    <div class="map-card" id="map-card"></div>
  </div>`;

function bindMapLayer() {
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
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(leafletMap);
  pinLayer = L.layerGroup().addTo(leafletMap);

  const me = Store.s.coords;
  if (MapView.center) leafletMap.setView(MapView.center, MapView.zoom);
  else if (me) leafletMap.setView([me.lat, me.lng], 9);
  else leafletMap.fitBounds(L.latLngBounds(ACTIVITIES.map((a) => [a.lat, a.lng])), { padding: [40, 40] });

  leafletMap.on("moveend", () => { MapView.center = leafletMap.getCenter(); MapView.zoom = leafletMap.getZoom(); });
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

function selectPlace(id, redraw = true) {
  MapView.selected = id;
  const box = $("#map-card");
  if (!box) return;
  const a = id && byId(id);
  $("#map-layer").classList.toggle("has-card", !!a);
  if (!a) { box.classList.remove("show"); if (redraw) drawPins(exploreResults()); return; }
  const dist = formatDistance(distanceKm(a));
  box.innerHTML = `
    <a class="map-place" href="#/activity/${a.id}">
      ${thumbHTML(TYPES[a.type])}
      <span class="row-text">
        <small>${esc(a.type)}</small>
        <strong>${esc(a.name)}</strong>
        <small>${esc(a.location)}${dist ? ` · ${dist}` : ""} · ${esc(a.duration)}</small>
      </span>
      ${icon("chevron-right", 18, "chev")}
    </a>`;
  box.classList.add("show");
  if (redraw) drawPins(exploreResults());
}
