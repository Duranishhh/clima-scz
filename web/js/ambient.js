// The living background of the narrative pages (not Explorar or Laboratorio,
// where people work). Every few seconds something small happens behind the
// content: swallows cross, toborochi petals fall, a gust passes. What happens
// follows the real weather: the latest report from Santa Cruz's airports
// decides whether a shower goes by, how often there is wind, and whether it is
// night, when fireflies come out.
//
// Only transform and opacity are animated, so it runs on the compositor and
// does not slow the page down. It stops in hidden tabs and never starts for
// people who prefer less motion.

import { getObservation } from "./live.js";
import { el } from "./ui.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const QUIET = new Set(["explorar", "laboratorio"]);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const layer = el("div", { class: "life", "aria-hidden": "true" });
let weather = { rain: false, wind: 8, night: false };
let timer = null;

function svg(markup, width, height, viewBox, cls) {
  const holder = document.createElement("div");
  // fixed drawings written here, never data
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}" class="${cls}">${markup}</svg>`;
  return holder.firstChild;
}

/** Put an element on the layer, play its frames and take it away. */
function play(node, frames, options) {
  layer.append(node);
  return node.animate(frames, { fill: "both", ...options }).finished.catch(() => {}).then(() => node.remove());
}

// ------------------------------------------------------------------ what can happen
const BIRD = `<g class="life-bird"><path d="M38 30C44 24 58 24 70 30C62 36 46 38 38 30ZM68 30L96 20L80 31L96 42L68 32M31 28l-5 1.6l5 1"/><circle cx="36" cy="29" r="5"/>
  <g class="life-wing"><path d="M48 27C40 12 24 4 4 2C20 12 32 22 44 30"/><path d="M56 33C50 46 36 56 16 60C32 48 44 40 52 32"/></g></g>`;

/** A small flock crossing the page in a loose line, each with its own rhythm. */
function swallows() {
  const toRight = Math.random() < 0.5, n = Math.round(rnd(2, 5)), y = rnd(0.08, 0.6) * innerHeight, time = rnd(13000, 19000);
  for (let k = 0; k < n; k++) {
    const size = rnd(46, 78), drift = rnd(-0.16, 0.1) * innerHeight, start = toRight ? -140 : innerWidth + 60, end = toRight ? innerWidth + 140 : -160;
    const bird = svg(BIRD, size, size * 0.6, "0 0 104 62", "life-ink");
    bird.style.setProperty("--flap", `${rnd(0.42, 0.7).toFixed(2)}s`);
    const steps = 8, row = y + (k % 2 ? 1 : -1) * k * 24;
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const p = i / steps;
      return { transform: `translate(${start + (end - start) * p}px, ${row + drift * p + Math.sin(p * 9 + k) * 20}px) scaleX(${toRight ? -1 : 1})` };
    });
    play(bird, frames, { duration: time * rnd(0.92, 1.12), delay: k * rnd(320, 620), easing: "linear" });
  }
}

const PETALS = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="12" cy="5.4" rx="3.4" ry="5" transform="rotate(${a} 12 12)"/>`).join("") + `<circle cx="12" cy="12" r="2"/>`;

/** Toborochi flowers falling and swaying, as under the trees of the avenues. */
function petals() {
  const n = innerWidth < 700 ? 7 : 14, from = rnd(0, 0.7) * innerWidth;
  for (let k = 0; k < n; k++) {
    const size = rnd(12, 24), x = from + rnd(-60, 420), sway = rnd(26, 70), turn = rnd(-320, 320);
    const frames = Array.from({ length: 7 }, (_, i) => ({ opacity: i === 0 || i === 6 ? 0 : 1,
      transform: `translate(${x + i * 16 + Math.sin(i * 1.7 + k) * sway}px, ${-30 + (innerHeight + 60) * (i / 6)}px) rotate(${(turn * i) / 6}deg)` }));
    play(svg(PETALS, size, size, "0 0 24 24", "life-pink"), frames, { duration: rnd(9000, 15000), delay: rnd(0, 4200), easing: "linear" });
  }
}

const GUSTS = ["M0 30C70 30 110 4 150 4C190 4 196 36 168 40C150 42 146 24 160 22", "M0 18C90 18 150 10 210 10C262 10 280 38 250 46", "M0 12C60 12 100 18 150 16"];

/** Curls of wind drawn while they travel; faster when it is really blowing. */
function gust() {
  const toRight = Math.random() < 0.3, y = rnd(0.1, 0.85) * innerHeight, time = Math.max(2600, 6200 - weather.wind * 90);
  for (let k = 0; k < 4; k++) {
    const line = svg(`<path pathLength="1" d="${pick(GUSTS)}"/>`, rnd(190, 320), 52, "0 0 290 52", "life-ink life-gust");
    line.style.setProperty("--time", `${time}ms`);
    line.style.animationDelay = `${k * 260}ms`;
    const x = toRight ? -300 : innerWidth, end = toRight ? innerWidth * 0.8 : -80, row = y + k * 44 - 60, flip = toRight ? 1 : -1;
    play(line, [{ transform: `translate(${x}px, ${row}px) scaleX(${flip})`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.65 },
      { transform: `translate(${end}px, ${row - 20}px) scaleX(${flip})`, opacity: 0 }], { duration: time, delay: k * 260, easing: "ease-in-out" });
  }
}

/** A shower that crosses in a few seconds. */
function shower() {
  const n = innerWidth < 700 ? 26 : 56;
  for (let k = 0; k < n; k++) {
    const drop = el("i", { class: "life-drop" });
    const x = rnd(-0.05, 1.1) * innerWidth;
    play(drop, [{ transform: `translate(${x}px, -40px) rotate(12deg)` }, { transform: `translate(${x - innerHeight * 0.21}px, ${innerHeight + 40}px) rotate(12deg)` }],
      { duration: rnd(750, 1250), delay: rnd(0, 1200), iterations: Math.round(rnd(4, 6)), easing: "linear" });
  }
}

/** Cocuyos: warm dots that wander and breathe, only when it is night in Santa Cruz. */
function fireflies() {
  for (let k = 0; k < 16; k++) {
    const x = rnd(0, 1) * innerWidth, y = rnd(0.15, 0.95) * innerHeight;
    const frames = Array.from({ length: 7 }, (_, i) => ({ opacity: i % 2 ? 1 : 0,
      transform: `translate(${x + Math.sin(i * 1.3 + k) * 46}px, ${y - i * 9 + Math.cos(i + k) * 26}px)` }));
    play(el("i", { class: "life-glow" }), frames, { duration: rnd(7000, 12000), delay: rnd(0, 2500), easing: "ease-in-out" });
  }
}

// ------------------------------------------------------------------ when
function next() {
  const choices = weather.night ? [fireflies, fireflies, petals, gust] : [swallows, swallows, petals, petals, gust];
  if (weather.rain) choices.push(shower, shower, shower);
  if (weather.wind > 18) choices.push(gust, gust);
  return pick(choices);
}

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const busy = layer.childElementCount > 6; // let the previous one leave first
    if (!document.hidden && !busy) next()();
    schedule(busy ? 2500 : rnd(6500, 13000));
  }, ms);
}

/** Start or stop according to the section on screen. Called on every section change. */
export function ambient(page) {
  const alive = !QUIET.has(page) && !calm.matches;
  document.body.classList.toggle("is-alive", alive);
  if (!alive) { clearTimeout(timer); timer = null; layer.replaceChildren(); return; }
  if (timer) return;
  if (!layer.isConnected) document.querySelector(".bg-art").after(layer);
  schedule(1800);
  getObservation().then((obs) => {
    const hour = +new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/La_Paz" });
    weather = { night: hour >= 19 || hour < 6, wind: obs?.windKmh ?? 8, rain: /^(tsra|ts|vcts|shra|ra|dz|vcsh)/.test(obs?.wxKey ?? "") };
  }).catch(() => {});
}
calm.addEventListener("change", () => ambient(document.body.dataset.page));
