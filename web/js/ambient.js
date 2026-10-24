// The living background. It shows the weather of Santa Cruz at this moment,
// taken from the latest airport report: sun or moon, clouds, rain as heavy and
// as slanted as the real one, storms, fog or smoke; and what happens in it
// changes too. On a dry day macaws, a toucan and a hummingbird fly by; when it
// rains they take shelter and a sloth sleeps on its branch; at night there are
// fireflies. The flag waves faster the stronger the wind.
//
// The scenes drawn in assets/art.svg (sky-*) are switched with attributes on
// <body>. Explorar and Laboratorio, where people work, only get the still scene.
// Everything that moves uses transform and opacity, stops in hidden tabs and
// never starts for people who prefer less motion.
//
// To see another weather: ?clima=lluvia (or tormenta, despejado, nublado,
// cubierto, niebla, humo, viento, noche, dia; several with commas).

import { siteUrl } from "./data.js";
import { getObservation } from "./live.js";
import { el } from "./ui.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const QUIET = new Set(["explorar", "laboratorio"]);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const lasting = el("div", { class: "life", "aria-hidden": "true" });   // rain, clouds, fog: while the weather lasts
const passing = el("div", { class: "life", "aria-hidden": "true" });   // birds, petals...: one thing at a time
let now = { sky: "partly", rain: 0, wind: 8, from: 0, windy: false, night: false };
let known = false, timer = null, boltTimer = null, page = null;

// ------------------------------------------------------------------ the weather
/** Local hour of sunrise and sunset in Santa Cruz (17.78° S, 63.18° W, UTC-4). */
function daylight(date) {
  const day = (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const tilt = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365) * (Math.PI / 180);
  const half = (Math.acos(-Math.tan(-17.78 * (Math.PI / 180)) * Math.tan(tilt)) * 12) / Math.PI + 0.06;
  return [12.21 - half, 12.21 + half];
}

function localHour() {
  const d = new Date(Date.now() - 4 * 36e5);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
}

const RAIN = { dz: 1, vcsh: 1, ra_light: 1, ra: 2, shra: 2, tsra: 3, ra_heavy: 3, shra_heavy: 3 };
const SKY = { clear: "clear", FEW: "partly", SCT: "partly", BKN: "cloudy", OVC: "overcast" };

function weatherFrom(obs) {
  const [rise, set] = daylight(new Date()), hour = localHour(), wx = obs?.wxKey;
  const rain = RAIN[wx] ?? 0, wind = Math.max(obs?.windKmh ?? 8, (obs?.gustKmh ?? 0) * 0.7);
  return { rain, wind, from: obs?.windDir ?? 0, windy: wind >= 22, night: hour < rise || hour > set,
    sky: ["tsra", "ts", "vcts"].includes(wx) ? "storm" : rain ? "rain" : ["fu", "du"].includes(wx) ? "smoke"
      : ["fg", "br", "hz"].includes(wx) ? "fog" : SKY[obs?.skyKey] ?? "partly" };
}

/** ?clima=... shows another weather, to see every scene without waiting for it. */
function asked(real) {
  const words = (new URLSearchParams(location.search).get("clima") || "").toLowerCase().split(/[ ,+]+/);
  const set = { lluvia: { sky: "rain", rain: 2 }, llovizna: { sky: "rain", rain: 1 }, tormenta: { sky: "storm", rain: 3 }, despejado: { sky: "clear", rain: 0 },
    nublado: { sky: "cloudy", rain: 0 }, cubierto: { sky: "overcast", rain: 0 }, niebla: { sky: "fog", rain: 0 }, humo: { sky: "smoke", rain: 0 },
    viento: { wind: 38, windy: true, from: 320 }, surazo: { sky: "overcast", rain: 0, wind: 42, windy: true, from: 120 }, noche: { night: true }, dia: { night: false } };
  return words.reduce((w, k) => ({ ...w, ...set[k] }), real);
}

// ------------------------------------------------------------------ helpers
function svg(markup, width, height, viewBox, cls) {
  const holder = document.createElement("div");
  // fixed drawings written here, never data
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}" class="${cls}">${markup}</svg>`;
  return holder.firstChild;
}

/** Put something on the passing layer, play its frames and take it away. */
function play(node, frames, options) {
  passing.append(node);
  return node.animate(frames, { fill: "both", ...options }).finished.catch(() => {}).then(() => node.remove());
}

/** Is that point of the screen background, with no card over it? */
function open(x, y, also = "") {
  const e = document.elementFromPoint(x, y);
  return Boolean(e) && !e.closest(`.card, .finding, .site-header, .site-footer, .tabs, p, h1, a${also}`);
}

/** Wind towards the right (+1) or the left (-1) of the screen, as on a map with north up. */
const drift = () => (Math.sin((now.from * Math.PI) / 180) > 0.15 ? -1 : 1);

// ------------------------------------------------------------------ animals
// Animated pictures with transparent background (see assets/wildlife/LICENSE.txt),
// downloaded the first time each one appears.
const files = new Map();
async function animal(name, height) {
  if (!files.has(name)) files.set(name, fetch(siteUrl(`assets/wildlife/${name}.webp`)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))));
  // its own address for each individual: two birds sharing one would flap in unison
  const url = URL.createObjectURL(await files.get(name));
  const img = el("img", { class: "life-animal", src: url, alt: "", style: `height:${Math.round(height)}px` });
  await img.decode().catch(() => {});
  img.forget = () => URL.revokeObjectURL(url);
  return img;
}

/** Frames of a flight across the screen. `faces` is the side the drawing looks to: 1 right, -1 left. */
function flight({ faces, toRight, width, y, climb, waves, height, phase = 0, steps = 24 }) {
  const a = toRight ? -width * 1.3 : innerWidth + width * 0.3, b = toRight ? innerWidth + width * 0.3 : -width * 1.3, dir = toRight ? 1 : -1;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = i / steps, w = p * waves * 2 * Math.PI + phase;
    return { transform: `translate(${a + (b - a) * p}px, ${y + climb * p + Math.sin(w) * height}px) rotate(${(dir * Math.cos(w) * height) / 7}deg) scaleX(${dir * faces})` };
  });
}

/** Macaws fly in pairs, close to each other; now and then a third one follows. */
async function macaws() {
  const kind = pick(["paraba-roja", "paraba-azul"]), toRight = Math.random() < 0.5, n = Math.random() < 0.25 ? 3 : 2;
  const size = rnd(92, 132) * (innerWidth < 700 ? 0.72 : 1), y = rnd(0.08, 0.5) * innerHeight, climb = -rnd(0, 0.14) * innerHeight, time = rnd(11000, 15000);
  for (let k = 0; k < n; k++) {
    const h = size * (1 - k * 0.14), bird = await animal(k === 2 ? (kind === "paraba-roja" ? "paraba-azul" : "paraba-roja") : kind, h);
    play(bird, flight({ faces: -1, toRight, width: h * 0.8, y: y + k * h * 0.5, climb, waves: 2, height: 12, phase: k * 0.8 }),
      { duration: time * (1 + k * 0.04), easing: "linear" }).then(bird.forget);
    await wait(rnd(420, 760)); // also shifts the wing beat of each one
  }
}

/** A toucan alone, rising with each burst of wing beats and gliding down, as they do. */
async function toucan() {
  const toRight = Math.random() < 0.6, h = rnd(78, 108) * (innerWidth < 700 ? 0.75 : 1), bird = await animal("tucan", h);
  play(bird, flight({ faces: 1, toRight, width: h, y: rnd(0.14, 0.62) * innerHeight, climb: rnd(-0.1, 0.06) * innerHeight, waves: 3.5, height: 24, steps: 40 }),
    { duration: rnd(10500, 13500), easing: "linear" }).then(bird.forget);
}

// Flowers of the toborochi, in the coordinates of art.svg.
const FLOWERS = [[100, 512], [110, 470], [190, 462], [232, 462], [334, 522], [320, 486], [248, 452], [142, 482]];

/** A hummingbird that visits three or four flowers of the toborochi and leaves. */
async function hummingbird() {
  const scale = Math.max(innerWidth / 1600, (innerHeight * 1.12) / 1000), dx = (innerWidth - 1600 * scale) / 2, dy = (innerHeight * 1.12 - 1000 * scale) / 2;
  const lag = document.querySelector(".bg-art svg")?.getBoundingClientRect().top ?? 0;
  const spots = FLOWERS.map(([x, y]) => [x * scale + dx, y * scale + dy + lag]).filter(([x, y]) => x > 60 && x < innerWidth - 20 && y < innerHeight && open(x, y));
  if (spots.length < 2) return petals();
  const h = 52, bird = await animal("picaflor", h), beak = [h * 1.1, h * 0.14]; // where the beak ends in the drawing
  const at = ([x, y], jx = 0, jy = 0) => `translate(${x - beak[0] + jx}px, ${y - beak[1] + jy}px)`;
  const visit = spots.sort(() => Math.random() - 0.5).slice(0, 4), frames = [{ transform: at([-120, visit[0][1] - 160]), offset: 0 }];
  const each = 0.84 / visit.length;
  visit.forEach((s, k) => {
    const t = 0.08 + k * each;
    for (const [q, jx, jy] of [[0, -9, 0], [0.14, 0, 1], [0.3, -2, -3], [0.46, 0, 2], [0.62, -12, -5]]) frames.push({ transform: at(s, jx, jy), offset: t + q * each, easing: "ease-in-out" });
  });
  frames.push({ transform: at([innerWidth * 0.5, -160]), offset: 1 });
  await play(bird, frames, { duration: 3200 * visit.length });
  bird.forget();
}

/** A sloth asleep on its branch, coming from the edge of the screen where there is room. */
async function sloth() {
  const h = innerWidth < 700 ? 74 : 118, w = h * 1.84;
  const flag = document.querySelector(".flag-corner")?.getBoundingClientRect(); // not over the flag
  const places = [1, -1].flatMap((side) => [0.34, 0.46, 0.58, 0.7].map((p) => ({ side, y: p * innerHeight })))
    .filter(({ side, y }) => !(flag?.width && side > 0 && y + h > flag.top - 10))
    .filter(({ side, y }) => [0.25, 0.6, 0.9].every((q) => open(side > 0 ? innerWidth - w * q : w * q, y + h / 2, ", .city-map-svg, .map-info")));
  if (!places.length) return petals();
  const { side, y } = pick(places), img = await animal("perezoso", h);
  const x = side > 0 ? innerWidth - w + 10 : -10, out = side * (w + 30), turn = `scaleX(${side})`;
  img.style.transformOrigin = "50% 60%";
  await play(img, [{ transform: `translate(${x + out}px, ${y}px) ${turn}`, easing: "cubic-bezier(.2,.8,.3,1)" }, { transform: `translate(${x}px, ${y}px) ${turn}`, offset: 0.12 },
    { transform: `translate(${x}px, ${y + 4}px) rotate(${side * 1.2}deg) ${turn}`, offset: 0.4 }, { transform: `translate(${x}px, ${y}px) rotate(${-side}deg) ${turn}`, offset: 0.66 },
    { transform: `translate(${x}px, ${y}px) ${turn}`, offset: 0.9, easing: "ease-in" }, { transform: `translate(${x + out}px, ${y}px) ${turn}` }], { duration: 19000 });
  img.forget();
}

// ------------------------------------------------------------------ plants, wind and sky
const PETALS = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="12" cy="5.4" rx="3.4" ry="5" transform="rotate(${a} 12 12)"/>`).join("") + `<circle cx="12" cy="12" r="2"/>`;

/** Toborochi flowers falling and swaying; the wind carries them, the rain makes them drop faster. */
function petals() {
  const n = innerWidth < 700 ? 8 : 16, carried = drift() * Math.min(1, now.wind / 40) * innerWidth * 0.7, from = rnd(0, 0.75) * innerWidth - carried / 2;
  for (let k = 0; k < n; k++) {
    const size = rnd(13, 27), x = from + rnd(-80, 460), sway = rnd(26, 70), turn = rnd(-320, 320);
    const frames = Array.from({ length: 9 }, (_, i) => ({ opacity: i === 0 || i === 8 ? 0 : 1,
      transform: `translate(${x + (carried * i) / 8 + Math.sin(i * 1.5 + k) * sway}px, ${-30 + (innerHeight + 60) * (i / 8)}px) rotate(${(turn * i) / 8}deg)` }));
    play(svg(PETALS, size, size, "0 0 24 24", "life-pink"), frames, { duration: rnd(9000, 15000) / (now.rain ? 1.7 : 1) / (now.windy ? 1.4 : 1), delay: rnd(0, 4200), easing: "linear" });
  }
}

const GUSTS = ["M0 30C70 30 110 4 150 4C190 4 196 36 168 40C150 42 146 24 160 22", "M0 18C90 18 150 10 210 10C262 10 280 38 250 46", "M0 12C60 12 100 18 150 16"];

/** Curls of wind drawn while they travel, towards where it is really blowing. */
function gust() {
  const side = drift(), y = rnd(0.1, 0.85) * innerHeight, time = Math.max(2400, 6200 - now.wind * 90);
  for (let k = 0; k < (now.windy ? 7 : 4); k++) {
    const line = svg(`<path pathLength="1" d="${pick(GUSTS)}"/>`, rnd(190, 340), 52, "0 0 290 52", "life-ink life-gust");
    line.style.setProperty("--time", `${time}ms`);
    line.style.setProperty("--wait", `${k * 240}ms`);
    const x = side > 0 ? -300 : innerWidth, end = side > 0 ? innerWidth * 0.85 : -80, row = y + (k - 3) * 46;
    play(line, [{ transform: `translate(${x}px, ${row}px) scaleX(${side})`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.65 },
      { transform: `translate(${end}px, ${row - 20}px) scaleX(${side})`, opacity: 0 }], { duration: time, delay: k * 240, easing: "ease-in-out" });
  }
}

/** Cocuyos: warm dots that wander and breathe. */
function fireflies() {
  for (let k = 0; k < (innerWidth < 700 ? 12 : 24); k++) {
    const x = rnd(0, 1) * innerWidth, y = rnd(0.2, 0.97) * innerHeight;
    const frames = Array.from({ length: 9 }, (_, i) => ({ opacity: i % 2 ? 1 : 0.08,
      transform: `translate(${x + Math.sin(i * 1.3 + k) * 52}px, ${y - i * 9 + Math.cos(i + k) * 28}px)` }));
    frames[0].opacity = frames[8].opacity = 0;
    play(el("i", { class: "life-glow" }), frames, { duration: rnd(9000, 15000), delay: rnd(0, 3000), easing: "ease-in-out" });
  }
}

function shootingStar() {
  const x = rnd(0.25, 0.95) * innerWidth, y = rnd(0.06, 0.3) * innerHeight, d = rnd(260, 460);
  play(el("i", { class: "life-star" }), [{ transform: `translate(${x}px, ${y}px) rotate(152deg) scaleX(0)`, opacity: 0 }, { opacity: 1, offset: 0.25 },
    { transform: `translate(${x - d}px, ${y + d * 0.53}px) rotate(152deg) scaleX(1)`, opacity: 0 }], { duration: 1100, easing: "ease-out" });
}

const BOLT = "M44 0L14 62h26L18 116 72 46H44L64 0Z";

/** One bolt: drawn, two soft flickers, gone. The glow is faint on purpose. */
function lightning() {
  const h = rnd(150, 250), x = rnd(0.06, 0.9) * innerWidth;
  const bolt = svg(`<path d="${BOLT}"/>`, h * 0.66, h, "0 0 80 118", "life-bolt");
  bolt.style.transform = `translate(${x}px, ${rnd(48, 120)}px)`;
  play(bolt, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.25, offset: 0.34 }, { opacity: 0.9, offset: 0.46 }, { opacity: 0 }], { duration: 1150 });
  const glow = el("i", { class: "life-flash", style: `--x:${x + h * 0.3}px` });
  play(glow, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.35, offset: 0.34 }, { opacity: 0.8, offset: 0.46 }, { opacity: 0 }], { duration: 1150 });
}

// ------------------------------------------------------------------ while it lasts
const CLOUD = "M20 78a30 30 0 0 1 20-52a42 42 0 0 1 78-16a36 36 0 0 1 62 22a26 26 0 0 1 4 46ZM50 54q16-18 36-10";

/**
 * Rain on one canvas: nearer drops are longer, quicker and more opaque, all of
 * them lean with the wind, and where they land a ring opens on the ground.
 */
function rainField() {
  const canvas = el("canvas", { class: "life-rain" }), ctx = canvas.getContext("2d"), W = innerWidth, H = innerHeight, R = Math.min(1.5, devicePixelRatio || 1);
  canvas.width = W * R;
  canvas.height = H * R;
  ctx.scale(R, R);
  ctx.lineCap = "round";
  lasting.append(canvas);
  const n = Math.round([0, 40, 95, 170][now.rain] * Math.min(1, W / 1100)), lean = Math.tan((drift() * Math.min(26, 4 + now.wind * 0.55) * Math.PI) / 180);
  const pace = [1, 0.72, 1, 1.25][now.rain];
  // three distances, so each one is a single stroke of the pen
  const planes = [[0.3, 11, 520, 1.1], [0.55, 18, 760, 1.4], [0.85, 27, 1020, 1.8]].map(([opacity, length, speed, width], k) => ({ opacity, length, speed: speed * pace, width,
    drops: Array.from({ length: Math.round(n * [0.42, 0.35, 0.23][k]) }, () => [rnd(-0.2, 1.2) * W, rnd(-0.1, 1) * H, rnd(0.86, 1) * H]) }));
  const rings = [];
  let last = performance.now(), color = "", looked = -1e9;
  const frame = (t) => {
    if (!canvas.isConnected) return; // the weather changed
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (t - looked > 1000) { color = getComputedStyle(document.documentElement).getPropertyValue("--s1").trim(); looked = t; } // follows the theme
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = color;
    for (const { opacity, length, speed, width, drops } of planes) {
      ctx.globalAlpha = opacity;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const d of drops) {
        d[1] += speed * dt;
        d[0] += speed * dt * lean;
        if (d[1] > d[2]) {
          if (width > 1.2 && rings.length < 26) rings.push([d[0], d[2], 0]);
          d[0] = rnd(-0.2, 1.2) * W; d[1] = rnd(-160, -20); d[2] = rnd(0.86, 1) * H;
        }
        ctx.moveTo(d[0], d[1]);
        ctx.lineTo(d[0] - length * lean, d[1] - length);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1.2;
    for (let k = rings.length - 1; k >= 0; k--) {
      const g = rings[k];
      g[2] += dt / 0.75;
      if (g[2] >= 1) { rings.splice(k, 1); continue; }
      ctx.globalAlpha = 0.6 * (1 - g[2]);
      ctx.beginPath();
      ctx.ellipse(g[0], g[1], 3 + 15 * g[2], 1 + 4 * g[2], 0, 0, 7);
      ctx.stroke();
    }
  };
  requestAnimationFrame(frame);
}

function driftingClouds(n) {
  for (let k = 0; k < n; k++) {
    const w = rnd(150, 300), cloud = svg(`<path d="${CLOUD}"/>`, w, w * 0.44, "0 0 196 86", "life-ink life-cloud"), side = drift();
    const y = rnd(0.05, 0.5) * innerHeight, a = side > 0 ? -w - 20 : innerWidth + 20, b = side > 0 ? innerWidth + 20 : -w - 20;
    lasting.append(cloud);
    cloud.animate([{ transform: `translate(${a}px, ${y}px)` }, { transform: `translate(${b}px, ${y + rnd(-30, 30)}px)` }],
      { duration: rnd(95000, 150000) / (now.windy ? 2.4 : 1), delay: -rnd(0, 95000), iterations: Infinity });
  }
}

function veils() {
  for (let k = 0; k < 4; k++) {
    const veil = el("i", { class: "life-veil", style: `top:${k * 24 - 4}%` });
    lasting.append(veil);
    veil.animate([{ transform: "translateX(-22%)" }, { transform: "translateX(8%)" }], { duration: 38000 + k * 9000, delay: -k * 11000, iterations: Infinity, direction: "alternate", easing: "ease-in-out" });
  }
}

function drawLasting() {
  lasting.replaceChildren();
  clearTimeout(boltTimer);
  if (!document.body.classList.contains("is-alive")) return;
  if (now.rain) rainField();
  const clouds = { partly: 2, cloudy: 4, overcast: 6, rain: 4, storm: 5 }[now.sky];
  if (clouds) driftingClouds(innerWidth < 700 ? Math.ceil(clouds / 2) : clouds);
  if (now.sky === "fog" || now.sky === "smoke") veils();
  if (now.sky === "storm") {
    const strike = () => { if (!document.hidden) lightning(); boltTimer = setTimeout(strike, rnd(7000, 15000)); };
    boltTimer = setTimeout(strike, 2500);
  }
}

// ------------------------------------------------------------------ what passes by
function next() {
  const { night, rain, sky, windy } = now;
  const list = night ? [fireflies, fireflies, fireflies, sloth, sloth, petals] : rain || sky === "storm" ? [petals, petals, sloth, sloth, gust]
    : sky === "fog" || sky === "smoke" ? [petals, sloth, toucan, gust] : [macaws, macaws, macaws, toucan, toucan, hummingbird, hummingbird, petals, petals, gust];
  if (night && (sky === "clear" || sky === "partly")) list.push(shootingStar, shootingStar);
  if (windy) list.push(gust, gust, petals);
  return pick(list);
}

let previous = null;
function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const busy = passing.childElementCount > 4; // let the previous one leave first
    if (!document.hidden && !busy) {
      let what = next();
      if (what === previous) what = next(); // some variety
      previous = what;
      Promise.resolve(what()).catch(() => {});
    }
    schedule(busy ? 2500 : rnd(6000, 11000));
  }, ms);
}

// ------------------------------------------------------------------ the flag
let flagFile = null;
/** The flag of Santa Cruz, waving with the real wind: towards its side, and faster the stronger it blows. */
export async function mountFlag(box) {
  flagFile ??= fetch(siteUrl("assets/flag.svg")).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))));
  const text = await flagFile.catch(() => null);
  if (!text || !box.isConnected) return;
  const flag = document.importNode(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, true);
  flag.querySelectorAll("animate").forEach((a) => a.setAttribute("dur", `${Math.max(1.1, 3.8 - now.wind * 0.075).toFixed(2)}s`));
  flag.classList.add("flag");
  flag.classList.toggle("is-flipped", drift() < 0);
  box.replaceChildren(flag);
  if (calm.matches) flag.pauseAnimations();
}

// ------------------------------------------------------------------ switching
function applyWeather() {
  Object.assign(document.body.dataset, { sky: now.sky, time: now.night ? "night" : "day", wind: now.windy ? "strong" : "light" });
  drawLasting();
  document.querySelectorAll(".flag-box").forEach((box) => mountFlag(box));
}

async function look() {
  const obs = await getObservation().catch(() => null);
  const next = asked(weatherFrom(obs)), changed = !known || JSON.stringify(next) !== JSON.stringify(now);
  now = next;
  known = true;
  if (changed) applyWeather();
}

/** Start or stop according to the section on screen. Called on every section change. */
export function ambient(section) {
  const alive = !QUIET.has(section) && !calm.matches, was = document.body.classList.contains("is-alive");
  page = section;
  document.body.classList.toggle("is-alive", alive);
  if (!lasting.isConnected) document.querySelector(".bg-art").after(lasting, passing);
  if (!known) { now = asked(weatherFrom(null)); look(); setInterval(look, 10 * 60 * 1000); }
  if (alive !== was) drawLasting();
  if (!alive) { clearTimeout(timer); timer = null; passing.replaceChildren(); return; }
  if (!timer) schedule(2200);
}
calm.addEventListener("change", () => ambient(page));
let resizing = null;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(drawLasting, 400); });
