// Animated weather icons: Meteocons by Bas Milius (MIT, web/assets/weather/LICENSE.txt).
// Used as <img>, so each file keeps its own gradients and animation.

import { siteUrl } from "./data.js";
import { el } from "./ui.js";

export function weatherIcon(name, { size = 32, label = "", cls = "" } = {}) {
  return el("img", { class: `wx-icon ${cls}`.trim(), src: siteUrl(`assets/weather/${name}.svg`), width: size, height: size,
    alt: label, ...(label ? {} : { "aria-hidden": "true" }), decoding: "async" });
}

/** Icon for a WMO weather code (Open-Meteo forecast). */
export function iconForCode(code, day = true) {
  const time = day ? "day" : "night";
  if (code === 0) return `clear-${time}`;
  if (code <= 2) return `partly-cloudy-${time}`;
  if (code === 3) return "overcast";
  if (code <= 48) return "fog";
  if (code <= 57) return "drizzle";
  if (code <= 82) return "rain";
  return "thunderstorms-rain";
}

const WX = { tsra: "thunderstorms-rain", vcts: "thunderstorms", ts: "thunderstorms", shra_heavy: "rain", shra: "rain", vcsh: "drizzle",
  ra_heavy: "rain", ra_light: "drizzle", ra: "rain", dz: "drizzle", fg: "fog", br: "mist", fu: "smoke", hz: "haze", du: "dust" };

/** Icon for an airport report: the phenomenon if there is one, otherwise the sky. */
export function iconForObservation(obs, day = true) {
  if (obs.wxKey) return WX[obs.wxKey];
  if (obs.skyKey === "OVC") return "overcast";
  if (obs.skyKey === "BKN") return "cloudy";
  if (obs.skyKey === "SCT" || obs.skyKey === "FEW") return `partly-cloudy-${day ? "day" : "night"}`;
  return `clear-${day ? "day" : "night"}`;
}
