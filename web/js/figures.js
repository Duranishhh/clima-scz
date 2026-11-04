// The drawings that keep a long read company. Each stretch of a chapter (a
// passage) has one or two in the free margins: they come in as it is reached,
// stay beside it while it is read and leave with it.
//
// Coming and going is pure CSS, driven by the scroll itself: a sticky figure
// inside a track as tall as its passage, and a view() timeline (see .margin-*
// in the CSS). This file only loads each drawing when it is near and moves it
// while it is on screen. Two of them are moved by the reader: the ice cream
// melts and the plant is watered as the page goes down.
//
// On narrow screens there are no margins: the first figure of each chapter
// goes under its title instead.
//
// The drawings are Lottie files (assets/figures, with their credits), already
// cropped: "box" is the viewBox and "span" the part of the animation to play.

import { siteUrl } from "./data.js";
import { el } from "./ui.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const BY_SCROLL = new Set(["helado", "regadera"]);

/** Content of a chapter with its figures: { left: "name", right: "name" }, the first one also for narrow screens. */
export function passage(figures, ...content) {
  return el("div", { class: "passage" },
    ...Object.entries(figures).map(([side, name], k) => track(name, `at-${side}${k ? "" : " is-first"}`)), ...content);
}

function track(name, cls) {
  const figure = el("div", { class: "margin-figure" }), node = el("div", { class: `margin-track ${cls}`, "aria-hidden": "true", dataset: { figure: name } }, figure);
  const state = { node, figure, name, player: null, asked: false, seen: false };
  near.observe(node);
  onScreen.observe(node);
  tracks.set(node, state);
  alive.add(state);
  return node;
}

// ------------------------------------------------------------------ loading
const tracks = new WeakMap(), alive = new Set(), files = new Map();
let library = null;

function loadLibrary() {
  return library ??= new Promise((ok, fail) => {
    const script = el("script", { src: siteUrl("vendor/lottie-light-5.13.0.min.js") });
    script.onload = () => ok(window.lottie);
    script.onerror = () => { library = null; fail(new Error("lottie")); };
    document.head.append(script);
  });
}

function loadFile(name) {
  if (!files.has(name)) files.set(name, fetch(siteUrl(`assets/figures/${name}.json`)).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))));
  files.get(name).catch(() => files.delete(name));
  return files.get(name);
}

/** Free the drawings of a page that is no longer there. */
function sweep() {
  for (const state of alive) {
    if (state.node.isConnected) continue;
    state.player?.destroy();
    state.player = null;
    near.unobserve(state.node);
    onScreen.unobserve(state.node);
    reading.delete(state);
    alive.delete(state);
  }
}

async function load(state) {
  if (state.asked) return;
  state.asked = true;
  const [lottie, text] = await Promise.all([loadLibrary(), loadFile(state.name)]);
  sweep();
  if (!state.node.isConnected) return;
  const data = JSON.parse(text); // a copy of its own: the player writes on it
  state.span = data.span ?? [0, data.op - data.ip - 1];
  state.player = lottie.loadAnimation({ container: state.figure, renderer: "svg", loop: true, autoplay: false, animationData: data, rendererSettings: { viewBoxSize: data.box } });
  if (!BY_SCROLL.has(state.name)) state.player.setSubframe(false); // painted at its own 24 or 30 frames a second, not 60
  state.player.goToAndStop(state.span[0] + (state.span[1] - state.span[0]) * (calm.matches ? 0.3 : 0), true);
  move(state);
}

// ------------------------------------------------------------------ moving
const near = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { near.unobserve(e.target); load(tracks.get(e.target)).catch(() => {}); }
}, { rootMargin: "500px 0px" });

const onScreen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const state = tracks.get(e.target);
    state.seen = e.isIntersecting;
    e.target.classList.toggle("is-seen", e.isIntersecting); // for browsers without scroll timelines
    if (e.target.isConnected) move(state); else sweep(); // the section was left
  }
}, { rootMargin: "-12% 0px" });

const reading = new Set(); // figures on screen that follow the scroll

function move(state) {
  const { player, seen, name, span } = state;
  if (!player || calm.matches) return;
  if (BY_SCROLL.has(name)) {
    if (seen) reading.add(state); else reading.delete(state);
    follow();
  } else if (seen) player.playSegments(span, !player.isPaused || player.currentFrame < 1);
  else player.pause();
}

/** The frame of the drawing that corresponds to how much of its passage has been read. */
function follow() {
  for (const { node, player, span } of reading) {
    const box = node.getBoundingClientRect(), tall = box.height > innerHeight * 0.5;
    const read = tall ? (innerHeight * 0.62 - box.top) / (box.height - innerHeight * 0.16) : (innerHeight * 0.82 - box.top) / (innerHeight * 0.6);
    player.goToAndStop(span[0] + (span[1] - span[0]) * Math.min(1, Math.max(0, read)), true);
  }
}

let asked = false;
addEventListener("scroll", () => {
  if (asked || !reading.size) return;
  asked = true;
  requestAnimationFrame(() => { asked = false; follow(); });
}, { passive: true });
