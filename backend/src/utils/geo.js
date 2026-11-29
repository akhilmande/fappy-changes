// Great-circle distance between two lat/lng points using the haversine
// formula. Returns kilometers. Good enough for "nearest creators first" —
// we don't need geodesic precision here.

const EARTH_RADIUS_KM = 6371;

const toRad = (deg) => (deg * Math.PI) / 180;

export const haversineKm = (lat1, lng1, lat2, lng2) => {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
};

// True only when both coordinates are real, finite numbers.
export const hasCoords = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng);
