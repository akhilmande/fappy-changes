// Thin promise wrapper around the browser Geolocation API. Resolves with
// { latitude, longitude }. Rejects with a human-readable message the caller
// can surface in the UI.
export function getCurrentLocation(options = {}) {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Geolocation isn't supported by this browser."));
      return;
    }

    // Geolocation is blocked on insecure origins. On a phone this is the usual
    // reason it "doesn't work": the app was opened over plain http (the LAN IP)
    // instead of the https:// link. Fail fast with a clear message rather than
    // hang on a callback the browser never fires.
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      reject(
        new Error(
          "Location needs a secure (HTTPS) connection. Open the app using the https:// link — not the http:// IP address."
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        const messages = {
          1: "Location permission denied. You can still continue without it.",
          2: "Location unavailable right now. Try again or continue without it.",
          3: "Location request timed out. Try again or continue without it.",
        };
        reject(new Error(messages[err.code] || "Could not get your location."));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0, ...options }
    );
  });
}
