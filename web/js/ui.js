// Tiny DOM helpers. Text always goes in through textContent / text nodes,
// never innerHTML, so data-derived strings cannot inject markup.

import { MONTHS_LONG, locale } from "./format.js";
import { t as tr } from "./i18n.js";

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "style") node.setAttribute("style", v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

/** Text of a catalog with its **key words** in bold, as children for el(). */
export function emphasis(text) {
  return text.split("**").map((part, k) => (k % 2 ? el("strong", {}, part) : part));
}

/**
 * A pill that slides to the chosen button of a group instead of jumping. Its
 * two edges move at different speeds (see .thumb in the CSS), so it stretches
 * on the way. It follows the ARIA attribute, whoever changes it.
 */
export function slidingThumb(group, attribute) {
  const thumb = el("i", { class: "thumb", "aria-hidden": "true" });
  let last = null;
  const place = (moving) => {
    const b = group.querySelector(`button[${attribute}="true"]`);
    thumb.hidden = !b || !b.offsetWidth;
    if (thumb.hidden) return;
    const left = b.offsetLeft, right = group.clientWidth - left - b.offsetWidth;
    thumb.classList.toggle("is-still", !moving || last === null);
    thumb.classList.toggle("to-left", last !== null && left < last);
    Object.assign(thumb.style, { left: `${left}px`, right: `${right}px`, top: `${b.offsetTop}px`, height: `${b.offsetHeight}px` });
    last = left;
  };
  group.prepend(thumb);
  group.classList.add("has-thumb");
  new MutationObserver(() => place(true)).observe(group, { subtree: true, attributes: true, attributeFilter: [attribute] });
  // first placement, and whenever the buttons change size (font arriving, wrapping)
  new ResizeObserver(() => place(false)).observe(group);
}

/** Segmented control. options: [{value, label}]. */
export function segmented(label, options, value, onChange) {
  const group = el("div", { class: "seg", role: "group", "aria-label": label });
  const buttons = options.map((o) => {
    const b = el("button", { type: "button", "aria-pressed": String(o.value === value) }, o.label);
    b.addEventListener("click", () => {
      buttons.forEach((x) => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", "true");
      onChange(o.value);
    });
    return b;
  });
  group.append(...buttons);
  slidingThumb(group, "aria-pressed");
  return control(label, group);
}

export function control(label, input) {
  const id = input.id || `c-${Math.random().toString(36).slice(2, 8)}`;
  if (!input.id && input.tagName !== "DIV") input.id = id;
  const lab = input.tagName === "DIV"
    ? el("span", { class: "label" }, label)
    : el("label", { for: input.id }, label);
  return el("div", { class: "control" }, lab, input);
}

/** <select> of variables grouped by category; `measured` adds the airports' own. */
export function varSelect(meta, value, onChange, { filter = () => true, measured = false } = {}) {
  const s = el("select");
  for (const cat of meta.categories) {
    const vars = (measured ? meta.all : meta.variables).filter((v) => v.category === cat.id && filter(v));
    if (!vars.length) continue;
    const g = el("optgroup", { label: cat.name });
    for (const v of vars) g.append(el("option", { value: v.id, selected: v.id === value }, v.unit ? `${v.name} (${v.unit})` : v.name));
    s.append(g);
  }
  s.value = value;
  s.addEventListener("change", () => onChange(s.value));
  return s;
}

export function select(options, value, onChange) {
  const s = el("select");
  for (const o of options) s.append(el("option", { value: o.value, selected: o.value === value }, o.label));
  s.value = String(value);
  s.addEventListener("change", () => onChange(s.value));
  return s;
}

export function checkbox(label, checked, onChange) {
  const input = el("input", { type: "checkbox" });
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  return el("label", { class: "check" }, input, label);
}

let pickerCount = 0;
/**
 * A date as day, month and year lists, each with its label, in the order the
 * language writes dates. A native date field would use the browser's own format
 * (often month/day/year) whatever the page language. Impossible dates
 * (31 February, after the last data) move to the nearest valid one.
 */
export function datePicker(label, value, first, last, onChange) {
  let [y, m, d] = value.split("-").map(Number);
  const y0 = +first.slice(0, 4), y1 = +last.slice(0, 4), uid = ++pickerCount;
  const daysIn = () => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const opts = (a, b, text = String) => Array.from({ length: b - a + 1 }, (_, k) => ({ value: String(a + k), label: text(a + k) }));
  const field = (part, sel) => {
    sel.id = `date-${uid}-${part}`; sel.dataset.part = part;
    return [el("label", { for: sel.id }, tr(`date.${part}`)), sel];
  };
  const dayBox = el("div", { class: "control" });
  const drawDay = () => dayBox.replaceChildren(...field("day", select(opts(1, daysIn()), String(d), (v) => { d = +v; commit(); })));
  const monthSel = select(opts(1, 12, (k) => MONTHS_LONG[k - 1]), String(m), (v) => { m = +v; commit(); });
  const yearSel = select(opts(y0, y1).reverse(), String(y), (v) => { y = +v; commit(); });
  function commit() {
    d = Math.min(d, daysIn());
    let iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (iso > last || iso < first) {
      iso = iso > last ? last : first;
      [y, m, d] = iso.split("-").map(Number);
      monthSel.value = String(m); yearSel.value = String(y);
    }
    const focused = document.activeElement?.dataset?.part === "day";
    drawDay();
    if (focused) dayBox.querySelector("select").focus();
    onChange(iso);
  }
  drawDay();
  const parts = { day: dayBox, month: el("div", { class: "control" }, ...field("month", monthSel)),
    year: el("div", { class: "control" }, ...field("year", yearSel)) };
  const order = new Intl.DateTimeFormat(locale).formatToParts(Date.UTC(2000, 0, 1)).map((x) => x.type).filter((x) => parts[x]);
  return el("div", { class: "date-picker", role: "group", "aria-label": label }, ...order.map((x) => parts[x]));
}

/** Read/write view state in the hash query: #/route?key=value */
export function readQuery() {
  const q = location.hash.split("?")[1] || "";
  return Object.fromEntries(new URLSearchParams(q));
}

export function writeQuery(params) {
  const route = location.hash.split("?")[0] || "#/";
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
  const next = `${route}${q.toString() ? "?" + q : ""}`;
  if (next !== location.hash) history.replaceState(null, "", next);
}

export function clear(node) {
  while (node.firstChild) node.firstChild.remove();
}
