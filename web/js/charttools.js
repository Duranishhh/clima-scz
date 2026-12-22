// The two small buttons every chart has: show the grid, and download the chart.
//
// The image is the chart as the person sees it (theme, colours, zoom, grid)
// plus what is HTML on the page and would be lost: its title, its legend and
// the credit to the data source.

import { icon } from "./icons.js";
import { t as tr } from "./i18n.js";
import { el } from "./ui.js";

const gridOn = new Map(); // remembered by page and position, so a theme or language change keeps it
const MAX_PNG = 1.5e6;

function keyOf(container) {
  const tool = new URLSearchParams(location.hash.split("?")[1]).get("tool") || ""; // each Lab tool remembers its own
  return `${document.body.dataset.page}|${tool}|${[...document.querySelectorAll("#app .chart")].indexOf(container)}`;
}

/** Full grid on every axis, or nothing (the chart keeps its own light lines). */
function gridOption(option, t) {
  const line = { show: true, lineStyle: { color: t.axis, width: 1, type: "solid", opacity: 0.8 } };
  const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  const covered = list(option.series).some((s) => s.type === "heatmap" || s.barWidth === "100%");
  // month axes place their labels by hand (customValues): the lines go in the same places
  const axis = (a) => ({ splitLine: line, ...(covered ? { z: 5 } : {}),
    ...(a.axisLabel?.customValues ? { axisTick: { show: false, customValues: a.axisLabel.customValues } } : {}) });
  const out = {};
  for (const name of ["xAxis", "yAxis", "angleAxis", "radiusAxis"]) if (option[name]) out[name] = list(option[name]).map(axis);
  // several y axes: only the first draws lines, or they would cross each other
  if (out.yAxis?.length > 1) out.yAxis = out.yAxis.map((a, k) => (k ? {} : a));
  if (option.calendar) out.calendar = list(option.calendar).map(() => ({ splitLine: { ...line, lineStyle: { color: t.text2, width: 1 } } }));
  return out;
}

/** Add the buttons to a chart. `getTokens` gives the colours of the current theme. */
export function addChartTools(chart, container, getTokens) {
  const key = keyOf(container);
  const set = chart.setOption.bind(chart);
  let last = null;
  // Views redraw with the whole option; the grid is put back on top each time.
  chart.setOption = (option, ...rest) => {
    last = option;
    set(option, ...rest);
    if (gridOn.get(key)) set(gridOption(option, getTokens()));
  };

  const gridBtn = el("button", { type: "button", class: "chart-tool", title: tr("chart.grid"), "aria-label": tr("chart.grid"),
    "aria-pressed": String(Boolean(gridOn.get(key))) }, icon("grid-3x3", { size: 15 }));
  gridBtn.addEventListener("click", () => {
    const on = !gridOn.get(key);
    gridOn.set(key, on);
    gridBtn.setAttribute("aria-pressed", String(on));
    if (!last) return;
    const zoom = chart.getOption().dataZoom?.map(({ start, end }) => ({ start, end })); // keep the person's zoom
    chart.setOption(last, true);
    if (zoom?.length) set({ dataZoom: zoom });
  });
  const saveBtn = el("button", { type: "button", class: "chart-tool", title: tr("chart.download"), "aria-label": tr("chart.download") },
    icon("download", { size: 15 }));
  const tools = el("div", { class: "chart-tools" }, gridBtn, saveBtn);

  // In the corner of the card; inside the chart itself if the card already has another chart's buttons.
  let host = container.closest("[data-chart-host], .card") || container;
  if (host.querySelector(":scope > .chart-tools")) host = container;
  saveBtn.addEventListener("click", () => saveImage(chart, container.closest("[data-chart-host], .card") || container, getTokens()));
  host.classList.add("has-chart-tools");
  host.append(tools);
}

// ------------------------------------------------------------------ image
function legendItems(host) {
  const nodes = [...host.querySelectorAll(".legend-item"), ...document.querySelectorAll("[data-export-legend] .chip")];
  return nodes.filter((n) => n.offsetParent).map((n) => {
    const mark = n.querySelector("i");
    const style = mark ? getComputedStyle(mark) : null;
    const line = mark && /key-(line|dash)/.test(mark.className);
    const filled = style && style.backgroundColor !== "rgba(0, 0, 0, 0)";
    return { text: n.textContent.replace(/[×✕]/g, "").trim(), color: style && (line || !filled ? style.color : style.backgroundColor),
      kind: !mark ? null : /dash/.test(mark.className) ? "dash" : line ? "line" : /dot/.test(mark.className) ? "dot" : "rect" };
  });
}

function wrap(ctx, text, width) {
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > width && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}

/** What the chart shows, beyond its title: the options chosen in the card, or the card's own subtitle. */
function subtitle(host) {
  const chosen = [...host.querySelectorAll(".controls select")].map((s) => s.selectedOptions[0]?.textContent.trim());
  return chosen.filter(Boolean).join(" · ") || host.querySelector(":scope > .card-sub")?.textContent.trim() || "";
}

async function saveImage(chart, host, t) {
  const R = 2, pad = 24, W = chart.getWidth() + pad * 2, inner = W - pad * 2;
  const given = host.querySelector("[data-export-title]")?.dataset.exportTitle;
  const title = (given || host.querySelector("h3, .day-year-title, .now-sub, .card-head h2, h2")?.textContent || document.querySelector("h1").textContent).trim();
  const sub = given ? "" : subtitle(host);
  const img = new Image();
  img.src = chart.getDataURL({ type: "png", pixelRatio: R, backgroundColor: t.surface, excludeComponents: ["dataZoom"] });
  await img.decode();
  const chartH = chart.getHeight() - (chart.getOption().dataZoom?.length ? 36 : 0); // without the navigator's strip
  const items = legendItems(host);

  // measure first, so the canvas has exactly the height it needs
  const probe = document.createElement("canvas").getContext("2d");
  const titleFont = `600 19px ${t.display}`, textFont = `500 13px ${t.font}`, smallFont = `400 12px ${t.font}`;
  probe.font = titleFont;
  const titleLines = wrap(probe, title, inner);
  probe.font = smallFont;
  const subLines = sub ? wrap(probe, sub, inner) : [];
  const topH = pad + titleLines.length * 25 + subLines.length * 18;
  probe.font = textFont;
  let x = 0, row = 0;
  const placed = items.map((it) => {
    const w = probe.measureText(it.text).width + (it.kind ? 24 : 0);
    if (x && x + w > inner) { x = 0; row++; }
    const at = { ...it, x, row };
    x += w + 18;
    return at;
  });
  const headH = topH + 4 + (placed.length ? (row + 1) * 22 + 6 : 0);
  const H = headH + chartH + 46;

  const canvas = el("canvas", { width: W * R, height: H * R });
  const ctx = canvas.getContext("2d");
  ctx.scale(R, R);
  ctx.fillStyle = t.surface; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = t.text; ctx.font = titleFont; ctx.textBaseline = "middle";
  titleLines.forEach((line, k) => ctx.fillText(line, pad, pad + 10 + k * 25));
  ctx.fillStyle = t.text2; ctx.font = smallFont;
  subLines.forEach((line, k) => ctx.fillText(line, pad, pad + titleLines.length * 25 + 6 + k * 18));
  const y0 = topH + 14;
  ctx.font = textFont;
  for (const it of placed) {
    const px = pad + it.x, py = y0 + it.row * 22;
    ctx.fillStyle = ctx.strokeStyle = it.color || t.text2;
    if (it.kind === "rect") ctx.fillRect(px, py - 5, 11, 11);
    else if (it.kind === "dot") { ctx.beginPath(); ctx.arc(px + 6, py, 4.5, 0, 7); ctx.fill(); }
    else if (it.kind) {
      ctx.lineWidth = 2.5; ctx.setLineDash(it.kind === "dash" ? [4, 3] : []);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 16, py); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = t.text2; ctx.fillText(it.text, px + (it.kind ? 22 : 0), py + 1);
  }
  ctx.drawImage(img, 0, 0, img.width, chartH * R, pad, headH, chart.getWidth(), chartH);
  ctx.font = smallFont; ctx.fillStyle = t.text2;
  ctx.fillText(host.querySelector("[data-export-credit]")?.dataset.exportCredit || tr("chart.credit"), pad, H - 20);
  ctx.textAlign = "right"; ctx.fillStyle = t.accent; ctx.font = `600 12px ${t.font}`;
  ctx.fillText("duranishhh.github.io/clima-scz", W - pad, H - 20);

  // PNG keeps lines and text sharp and is small for flat colours; only a very
  // dense chart is lighter as JPEG.
  const blob = (type, q) => new Promise((ok) => canvas.toBlob(ok, type, q));
  let file = await blob("image/png"), ext = "png";
  if (file.size > MAX_PNG) { file = await blob("image/jpeg", 0.92); ext = "jpg"; }
  const name = title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const a = el("a", { href: URL.createObjectURL(file), download: `clima-scz_${name}.${ext}` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
