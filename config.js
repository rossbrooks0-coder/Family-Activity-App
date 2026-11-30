// App settings you might want to change.
const CONFIG = {
  appName: "Little Explorers",

  // Where "Suggest a place" submissions go.
  // Leave empty for now: suggestions are only kept on the parent's phone.
  // If you put an email address here, the app will open the parent's email
  // app with the suggestion filled in, ready to send to you.
  // (Later we can replace this with a proper online inbox.)
  suggestionsEmail: "",

  // Where "Send feedback" goes (same idea as above).
  feedbackEmail: "",

  // Mapbox public access token (starts with pk.) used for every map style. The map needs it.
  // It's restricted in the Mapbox account to the app's web address, so nobody else can use it.
  mapboxToken: "pk.eyJ1Ijoicm9zc2Jyb29rczAiLCJhIjoiY214M2htODFmMDQ5bDMwc2hrbHM3M2xzYyJ9.coOFU7qSZgxZLM_oVRC-tQ",
};
