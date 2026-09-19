// Entry point: theme toggle and a tiny hash router (#/route?state).

import { ambient } from "./ambient.js";
import { loadCompassFont } from "./compass.js";
import { chartsReady, disposeAll } from "./charts.js";
import { fmtLongDate, fmtNum, getMeta, localizeMeta, siteUrl } from "./data.js";
import { setLanguage } from "./format.js";
import { lang, loadCatalog, otherLanguageUrl, t as tr } from "./i18n.js";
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

// These sections are charts from top to bottom; the others do not wait for the chart library.
const CHART_SECTIONS = new Set(["explorar", "laboratorio", "analisis", "tu-dia"]);

const app = document.getElementById("app");
let currentKey = null;
let renderToken = 0;

function routeKey() {
  const path = (location.hash.replace(/^#\/?/, "").split("?")[0] || "").split("/")[0];
  return path in routes ? path : "";
}

// ------------------------------------------------------------------ transitions
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Change the page with the browser's View Transitions: "page" slides the new
 * section in, "swap" crossfades the same one (theme, language). Browsers
 * without it, and people who prefer less motion, get the change directly.
 */
async function transition(kind, change) {
  if (!document.startViewTransition || calm.matches || document.visibilityState !== "visible") return change();
  const root = document.documentElement;
  root.dataset.vt = kind;
  const vt = document.startViewTransition(change);
  vt.ready.catch(() => {});
  vt.finished.catch(() => {}).then(() => { if (root.dataset.vt === kind) delete root.dataset.vt; });
  return vt.updateCallbackDone;
}

/** Grey blocks with a moving sheen while a section prepares its first content. */
function pageSkeleton() {
  return el("div", { class: "page-skeleton", "aria-hidden": "true" },
    el("i", { class: "sk sk-title" }), el("i", { class: "sk sk-line" }), el("i", { class: "sk sk-card" }), el("i", { class: "sk sk-card" }));
}

// A thin bar under the header, only when something takes long enough to notice.
let busyTimer = null;
document.addEventListener("busy", (e) => {
  if (e.detail > 0) busyTimer ??= setTimeout(() => document.body.classList.add("is-busy"), 150);
  else { clearTimeout(busyTimer); busyTimer = null; document.body.classList.remove("is-busy"); }
});

function markSection(key) {
  document.body.dataset.page = key || "inicio";
  ambient(document.body.dataset.page);
  document.querySelectorAll(".site-nav a").forEach((a) => {
    const active = (a.dataset.route === "inicio" ? "" : a.dataset.route) === key;
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    // On narrow screens the sections scroll sideways: bring the current one into view.
    const nav = a.parentElement;
    if (active && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2;
  });
}

/** Draw the current section. `before` runs in the same visual change (theme, language). */
async function render({ force = false, before = null } = {}) {
  const key = routeKey();
  if (key === currentKey && !force) return;
  const firstRender = currentKey === null, isNewRoute = key !== currentKey;
  currentKey = key;
  const token = ++renderToken;

  try {
    const [meta, mod] = await Promise.all([getMeta(), routes[key](), CHART_SECTIONS.has(key) ? chartsReady : null]);
    if (token !== renderToken) return;
    let drawn;
    const change = () => {
      before?.();
      markSection(key);
      disposeAll();
      // Re-rendering the same page (theme, language, shared link): hold its
      // height and scroll position, so it never collapses while it rebuilds.
      // Data and live weather come from caches, so the rebuild is immediate.
      const keep = isNewRoute ? null : { y: window.scrollY, h: app.offsetHeight };
      if (keep) app.style.minHeight = `${keep.h}px`;
      clear(app);
      drawn = Promise.resolve(mod.render(app, meta));
      if (!app.childElementCount) app.append(pageSkeleton());
      if (isNewRoute) window.scrollTo(0, 0);
      else {
        window.scrollTo(0, keep.y);
        setTimeout(() => { if (token === renderToken) app.style.minHeight = ""; }, 900);
      }
      // The browser holds the old image meanwhile: never longer than this.
      return Promise.race([drawn.catch(() => {}), wait(isNewRoute ? 160 : 450)]);
    };
    await (firstRender ? change() : transition(isNewRoute ? "page" : "swap", change));
    await drawn;
    if (token !== renderToken) return;
    app.querySelector(".page-skeleton")?.remove();
    if (isNewRoute && !firstRender) app.focus({ preventScroll: true });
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
  const device = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  render({ force: true, before: () => {
    // The device's theme is the default. Choosing it again goes back to following the device.
    if (next === device) { delete document.documentElement.dataset.theme; localStorage.removeItem("theme"); }
    else { document.documentElement.dataset.theme = next; localStorage.setItem("theme", next); }
    paintToggle();
  } });
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!document.documentElement.dataset.theme) { paintToggle(); render({ force: true }); }
});

// ------------------------------------------------------------------ language
// Each language has its own URL (/clima-scz/ and /clima-scz/en/), as search
// engines expect, but switching does not reload: the texts of the header and
// footer are taken from the other language's page, the address changes, and the
// current section is redrawn where it was, with the same options and scroll.
// The choice is remembered so the next visit opens in that language.
const langLink = document.querySelector(".lang-switch");

function paintLanguageLink() {
  langLink.href = otherLanguageUrl();
  langLink.textContent = tr("lang.switchShort");
  langLink.title = tr("lang.switch");
  langLink.lang = langLink.hreflang = lang === "en" ? "es" : "en";
  toggle.setAttribute("aria-label", tr("theme.toggle"));
  toggle.title = tr("theme.toggle");
}

const shells = new Map(); // the other language's page, fetched once
function loadShell(url) {
  const key = new URL(url.split("#")[0], location.href).href;
  if (!shells.has(key)) {
    shells.set(key, fetch(key).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      .then((html) => new DOMParser().parseFromString(html, "text/html")));
    shells.get(key).catch(() => shells.delete(key));
  }
  return shells.get(key);
}

function applyShell(doc) {
  document.title = doc.title;
  for (const sel of ['meta[name="description"]', ".skip"]) {
    const from = doc.querySelector(sel), to = document.querySelector(sel);
    if (from?.content !== undefined) to.content = from.content; else to.textContent = from.textContent;
  }
  for (const a of document.querySelectorAll(".site-nav a")) {
    a.lastChild.textContent = doc.querySelector(`.site-nav a[data-route="${a.dataset.route}"]`).textContent;
  }
  for (const sel of [".site-nav", ".brand"]) {
    document.querySelector(sel).setAttribute("aria-label", doc.querySelector(sel).getAttribute("aria-label"));
  }
  document.querySelector(".footer-inner").replaceChildren(...document.importNode(doc.querySelector(".footer-inner"), true).childNodes);
}

async function switchLanguage() {
  const to = lang === "en" ? "es" : "en", url = otherLanguageUrl();
  const [doc, meta] = await Promise.all([loadShell(url), getMeta(), loadCatalog(to)]);
  localStorage.setItem("lang", to);
  await render({ force: true, before: () => {
    history.pushState(null, "", otherLanguageUrl());
    document.documentElement.lang = to;
    setLanguage(to);
    localizeMeta(meta);
    applyShell(doc);
    paintLanguageLink();
    paintFooter();
    livePill();
  } });
}

function languageSwitch() {
  paintLanguageLink();
  // pointing at the button already fetches what the switch needs
  const warm = () => { loadShell(otherLanguageUrl()).catch(() => {}); loadCatalog(lang === "en" ? "es" : "en").catch(() => {}); };
  langLink.addEventListener("pointerenter", warm, { passive: true });
  langLink.addEventListener("focus", warm);
  langLink.addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; // open in another tab: a normal link
    e.preventDefault();
    switchLanguage().catch(() => { localStorage.setItem("lang", lang === "en" ? "es" : "en"); location.href = otherLanguageUrl(); });
  });
  window.addEventListener("hashchange", paintLanguageLink);
  // Back and forward may reach an address of the other language: the chosen one stays.
  window.addEventListener("popstate", () => {
    const here = siteUrl(lang === "en" ? "en/" : "");
    if (location.href.split("#")[0].replace("index.html", "") !== here) history.replaceState(null, "", here + location.hash);
  });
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
  // absolute, because the address of the page changes with the language
  document.querySelector(".brand-mark use").setAttribute("href", siteUrl("assets/favicon.svg#mark"));
  document.querySelector('link[rel="icon"]').setAttribute("href", siteUrl("assets/favicon.svg"));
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

function paintFooter() {
  getMeta().then((meta) => {
    document.getElementById("footer-updated").textContent = tr("footer.updated", {
      end: fmtLongDate(Date.parse(meta.end + "T00:00:00Z")), updated: fmtLongDate(Date.parse(meta.updated)) });
  }).catch(() => {});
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
  paintFooter();
  // Charts draw text on a canvas: wait (briefly) for the web fonts so the
  // first render already uses them.
  Promise.race([Promise.all([document.fonts.ready, loadCompassFont()]), new Promise((r) => setTimeout(r, 900))]).then(() => render());
}

start();
