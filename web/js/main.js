// Entry point: theme toggle and a tiny hash router (#/route?state).

import { disposeAll } from "./charts.js";
import { getMeta } from "./data.js";
import { clear, el } from "./ui.js";

const routes = {
  "": () => import("./views/home.js"),
  explorar: () => import("./views/explore.js"),
  laboratorio: () => import("./views/lab.js"),
  analisis: () => import("./views/analysis.js"),
  datos: () => import("./views/datos.js"),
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
  const token = ++renderToken;

  document.querySelectorAll(".site-nav a").forEach((a) => {
    const active = (a.dataset.route === "inicio" ? "" : a.dataset.route) === key;
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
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
      el("h2", {}, "No se pudieron cargar los datos"),
      el("p", { class: "muted" }, "Revisa tu conexión e intenta recargar la página."),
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
toggle.addEventListener("click", () => {
  const next = effectiveTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  render({ force: true });
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!document.documentElement.dataset.theme) render({ force: true });
});

// ------------------------------------------------------------------ boot
function start() {
  getMeta().then((meta) => {
    const d = new Date(meta.updated);
    document.getElementById("footer-updated").textContent =
      `Datos hasta el ${meta.end.split("-").reverse().join("/")} · actualizado el ${d.toLocaleDateString("es-BO")}`;
  }).catch(() => {});
  render();
}

if (window.echarts) start();
else document.querySelector('script[src*="echarts"]').addEventListener("load", start);
