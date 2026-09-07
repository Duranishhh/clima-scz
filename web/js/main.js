// Entry point: theme toggle and a tiny hash router (#/route?state).

import { loadCompassFont } from "./compass.js";
import { disposeAll } from "./charts.js";
import { fmtLongDate, fmtNum, getMeta, siteUrl } from "./data.js";
import { lang, otherLanguageUrl, t as tr } from "./i18n.js";
import { icon } from "./icons.js";
import { STATIONS, getObservation } from "./live.js";
import { clear, el } from "./ui.js";

const routes = {
  "": () => import("./views/home.js"),
  explorar: () => import("./views/explore.js"),
  laboratorio: () => import("./views/lab.js"),
  analisis: () => import("./views/analysis.js"),
  datos: () => import("./views/datos.js"),
  "tu-dia": () => import("./views/day.js"),
};

const app = document.getElementById("app");
let currentKey = null;
let renderToken = 0;

function routeKey() {
  const path = (location.hash.replace(/^#\/?/, "").split("?")[0] || "").split("/")[0];
  return path in routes ? path : "";
}

async function render({ force = false } = {}) {
  const key = routeKey();
  if (key === currentKey && !force) return;
  const isNewRoute = key !== currentKey;
  currentKey = key;
  document.body.dataset.page = key || "inicio";
  const token = ++renderToken;

  document.querySelectorAll(".site-nav a").forEach((a) => {
    const active = (a.dataset.route === "inicio" ? "" : a.dataset.route) === key;
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    // On narrow screens the sections scroll sideways: bring the current one into view.
    const nav = a.parentElement;
    if (active && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2;
  });

  try {
    const [meta, mod] = await Promise.all([getMeta(), routes[key]()]);
    if (token !== renderToken) return;
    disposeAll();
    // Re-rendering the same page (theme switch, shared link): hold its height
    // and scroll position, so it never collapses and jumps while it rebuilds.
    // Data and live weather come from caches, so the rebuild is immediate.
    const keep = isNewRoute ? null : { y: window.scrollY, h: app.offsetHeight };
    if (keep) app.style.minHeight = `${keep.h}px`;
    clear(app);
    await mod.render(app, meta);
    if (isNewRoute) {
      window.scrollTo(0, 0);
      app.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, keep.y);
      setTimeout(() => { if (token === renderToken) app.style.minHeight = ""; }, 600);
    }
  } catch (err) {
    console.error(err);
    if (token !== renderToken) return;
    clear(app);
    app.append(el("div", { class: "card" },
      el("h2", {}, tr("error.title")),
      el("p", { class: "muted" }, tr("error.body")),
      el("p", { class: "small muted" }, String(err.message || err))));
  }
}

// writeQuery() uses replaceState, which never fires hashchange, so a hashchange
// is always real navigation (a link or a pasted URL): re-render even on the same route.
window.addEventListener("hashchange", () => render({ force: true }));

// ------------------------------------------------------------------ theme
const toggle = document.querySelector(".theme-toggle");
function effectiveTheme() {
  const set = document.documentElement.dataset.theme;
  if (set) return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function paintToggle() {
  // show the theme you would switch to
  toggle.replaceChildren(icon(effectiveTheme() === "dark" ? "sun" : "moon", { size: 17 }));
}
toggle.addEventListener("click", () => {
  const next = effectiveTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  paintToggle();
  render({ force: true });
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!document.documentElement.dataset.theme) { paintToggle(); render({ force: true }); }
});

// ------------------------------------------------------------------ font trial
// ------------------------------------------------------------------ language
// Each language has its own URL (/clima-scz/ and /clima-scz/en/), as search
// engines expect. The switch keeps the current view, and an explicit choice is
// remembered so the next visit opens in that language.
function languageSwitch() {
  const a = document.querySelector(".lang-switch");
  if (!a) return;
  const paint = () => { a.href = otherLanguageUrl(); };
  a.textContent = tr("lang.switchShort");
  a.title = tr("lang.switch");
  a.setAttribute("hreflang", lang === "en" ? "es" : "en");
  paint();
  window.addEventListener("hashchange", paint);
  a.addEventListener("click", () => { paint(); localStorage.setItem("lang", lang === "en" ? "es" : "en"); });
}

function redirectToChosenLanguage() {
  const chosen = localStorage.getItem("lang");
  if ((chosen === "en" || chosen === "es") && chosen !== lang) {
    location.replace(otherLanguageUrl());
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ chrome
function decorate() {
  languageSwitch();
  toggle.setAttribute("aria-label", tr("theme.toggle"));
  toggle.title = tr("theme.toggle");
  document.querySelectorAll(".site-nav a[data-icon]").forEach((a) => a.prepend(icon(a.dataset.icon, { size: 17 })));
  paintToggle();
  // Background line art, loaded once; purely decorative.
  fetch(siteUrl("assets/art.svg")).then((r) => (r.ok ? r.text() : "")).then((text) => {
    if (!text) return;
    const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
    document.querySelector(".bg-art").append(document.importNode(svg, true));
  }).catch(() => {});
  livePill();
  setInterval(() => { if (document.visibilityState === "visible") livePill(); }, 10 * 60 * 1000);
}

/** Header pill with the latest airport measurement, on every page. */
async function livePill() {
  const pill = document.querySelector(".live-pill");
  try {
    const obs = await getObservation();
    if (!obs) return;
    pill.replaceChildren(el("i", { class: "live-dot" }), el("b", {}, `${fmtNum(obs.temp, 0)}°`), el("span", { class: "live-pill-label" }, tr("live.pill")));
    pill.title = tr("live.pillTitle", { station: STATIONS[obs.station].name, min: Math.round(obs.ageMin) });
    pill.hidden = false;
  } catch { /* the pill simply stays hidden */ }
}

// ------------------------------------------------------------------ boot
function start() {
  if (redirectToChosenLanguage()) return;
  decorate();
  getMeta().then((meta) => {
    const d = new Date(meta.updated);
    document.getElementById("footer-updated").textContent = tr("footer.updated", {
      end: fmtLongDate(Date.parse(meta.end + "T00:00:00Z")), updated: fmtLongDate(d.getTime()) });
  }).catch(() => {});
  // Charts draw text on a canvas: wait (briefly) for the web fonts so the
  // first render already uses them.
  Promise.race([Promise.all([document.fonts.ready, loadCompassFont()]), new Promise((r) => setTimeout(r, 1500))]).then(() => render());
}

if (window.echarts) start();
else document.querySelector('script[src*="echarts"]').addEventListener("load", start);
