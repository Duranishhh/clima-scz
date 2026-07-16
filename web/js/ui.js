// Tiny DOM helpers. Text always goes in through textContent / text nodes,
// never innerHTML, so data-derived strings cannot inject markup.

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

/** <select> of variables grouped by category. */
export function varSelect(meta, value, onChange, { filter = () => true } = {}) {
  const s = el("select");
  for (const cat of meta.categories) {
    const vars = meta.variables.filter((v) => v.category === cat.id && filter(v));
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
