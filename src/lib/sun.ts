// Real sun position (NOAA approximation, accurate to a fraction of a degree).
// Used to light the globe exactly like the real Earth right now and to switch
// the app between day and night themes at local sunrise and sunset.

const RAD = Math.PI / 180;

function julianCentury(date: Date) {
  return (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
}

/** Latitude/longitude on Earth where the sun is directly overhead. */
export function subsolarPoint(date = new Date()) {
  const T = julianCentury(date);
  const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * RAD) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eqTime =
    (4 / RAD) *
    (y * Math.sin(2 * L0 * RAD) -
      2 * e * Math.sin(M * RAD) +
      4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) -
      0.5 * y * y * Math.sin(4 * L0 * RAD) -
      1.25 * e * e * Math.sin(2 * M * RAD)); // minutes
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  let lng = -(utcMinutes + eqTime - 720) / 4;
  lng = ((lng + 540) % 360) - 180;
  return { lat: decl, lng };
}

/** Sun height above the horizon in degrees at a place (negative = below horizon). */
export function sunAltitude(lat: number, lng: number, date = new Date()) {
  const s = subsolarPoint(date);
  const cosZ =
    Math.sin(lat * RAD) * Math.sin(s.lat * RAD) + Math.cos(lat * RAD) * Math.cos(s.lat * RAD) * Math.cos((lng - s.lng) * RAD);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) / RAD;
}

/** "night" once the sun is a little below the horizon (civil dusk), otherwise "day". */
export function phaseAt(lat: number, lng: number, date = new Date()): "day" | "night" {
  return sunAltitude(lat, lng, date) < -3 ? "night" : "day";
}

/** GeoJSON polygon covering the part of the Earth that is in night right now. */
export function nightPolygon(date = new Date()) {
  const s = subsolarPoint(date);
  const decl = Math.abs(s.lat) < 0.1 ? 0.1 : s.lat; // avoid division by zero at equinox
  const coords: [number, number][] = [];
  for (let lng = -180; lng <= 180; lng += 2) {
    const lat = Math.atan(-Math.cos((lng - s.lng) * RAD) / Math.tan(decl * RAD)) / RAD;
    coords.push([lng, lat]);
  }
  const pole = decl > 0 ? -90 : 90; // the pole facing away from the sun is in night
  coords.push([180, pole], [-180, pole], coords[0]);
  return {
    type: "Feature" as const,
    properties: {},
    geometry: { type: "Polygon" as const, coordinates: [coords] },
  };
}
