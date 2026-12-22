// Small, dependency-free statistics on Float64Arrays (NaN = missing).

import { getTimeIndex } from "./data.js";

// ------------------------------------------------------------------ basics
export function mean(a) {
  let s = 0, n = 0;
  for (const x of a) if (!Number.isNaN(x)) { s += x; n++; }
  return n ? s / n : NaN;
}

export function sum(a) {
  let s = 0, n = 0;
  for (const x of a) if (!Number.isNaN(x)) { s += x; n++; }
  return n ? s : NaN;
}

export function sortedFinite(a) {
  const out = [];
  for (const x of a) if (!Number.isNaN(x)) out.push(x);
  return out.sort((p, q) => p - q);
}

/** Linear-interpolated percentile of a sorted array, p in [0, 1]. */
export function quantile(sorted, p) {
  if (!sorted.length) return NaN;
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h), hi = Math.ceil(h);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo);
}

export function circularMean(degs) {
  let s = 0, c = 0, n = 0;
  for (const d of degs) {
    if (Number.isNaN(d)) continue;
    const r = (d * Math.PI) / 180;
    s += Math.sin(r); c += Math.cos(r); n++;
  }
  if (!n) return NaN;
  return ((Math.atan2(s, c) * 180) / Math.PI + 360) % 360;
}

// ------------------------------------------------------------------ resampling
const REDUCERS = {
  mean: (a) => mean(a),
  sum: (a) => sum(a),
  max: (a) => { let m = -Infinity; for (const x of a) if (x > m) m = x; return m === -Infinity ? NaN : m; },
  min: (a) => { let m = Infinity; for (const x of a) if (x < m) m = x; return m === Infinity ? NaN : m; },
  circular: circularMean,
};

/** Share of the days that need a value for a period to count. A total suffers more from a missing day than an average. */
const enoughDays = (how) => (how === "sum" ? 0.9 : 0.8);

/**
 * Resample daily values over [i0, i1] to day/week/month/year.
 * Incomplete periods at either end are dropped, so a half month never
 * looks like a dry month, and a period with many gaps is a gap itself.
 * Returns {x: period-start ms[], y: number[]}.
 */
export function resample(values, i0, i1, res, how = "mean") {
  const ti = getTimeIndex();
  if (res === "day") {
    const x = [], y = [];
    for (let i = i0; i <= i1; i++) { x.push(ti.ms[i]); y.push(values[i]); }
    return { x, y };
  }
  const reduce = REDUCERS[how] || REDUCERS.mean;
  const x = [], y = [];
  let buf = [], key = null, startMs = 0, expected = 0;
  const flush = () => {
    if (buf.length && buf.length === expected) {
      let valid = 0;
      for (const v of buf) if (!Number.isNaN(v)) valid++;
      x.push(startMs);
      y.push(valid >= enoughDays(how) * expected ? reduce(buf) : NaN);
    }
    buf = [];
  };
  for (let i = i0; i <= i1; i++) {
    let k, len, kStart;
    if (res === "year") {
      k = ti.year[i];
      len = isLeap(k) ? 366 : 365;
      kStart = Date.UTC(k, 0, 1);
    } else if (res === "month") {
      k = ti.year[i] * 12 + ti.month[i];
      len = daysInMonth(ti.year[i], ti.month[i]);
      kStart = Date.UTC(ti.year[i], ti.month[i] - 1, 1);
    } else { // week, Monday-based
      const wd = (new Date(ti.ms[i]).getUTCDay() + 6) % 7;
      kStart = ti.ms[i] - wd * 86400000;
      k = kStart;
      len = 7;
    }
    if (k !== key) { flush(); key = k; startMs = kStart; expected = len; }
    buf.push(values[i]);
  }
  flush();
  return { x, y };
}

export function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
export function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

// ------------------------------------------------------------------ climatology
const climCache = new WeakMap();

/**
 * Smoothed day-of-year climatology over the baseline years: for each day,
 * pool the values within +-7 days across all baseline years and take the
 * mean and percentiles. Index 1..366 (index 0 unused).
 */
export function dailyClimatology(values, baseline) {
  const key = baseline.join("-");
  let byKey = climCache.get(values);
  if (byKey?.[key]) return byKey[key];

  const ti = getTimeIndex();
  const buckets = Array.from({ length: 367 }, () => []);
  for (let i = 0; i < ti.n; i++) {
    const y = ti.year[i];
    if (y < baseline[0] || y > baseline[1] || Number.isNaN(values[i])) continue;
    buckets[ti.doy[i]].push(values[i]);
  }
  const W = 7;
  const out = { mean: new Float64Array(367), p10: new Float64Array(367), p50: new Float64Array(367),
    p90: new Float64Array(367), min: new Float64Array(367), max: new Float64Array(367) };
  for (let d = 1; d <= 366; d++) {
    const pool = [];
    for (let k = -W; k <= W; k++) {
      let dd = d + k;
      if (dd < 1) dd += 366;
      if (dd > 366) dd -= 366;
      for (const x of buckets[dd]) pool.push(x);
    }
    pool.sort((a, b) => a - b);
    out.mean[d] = pool.reduce((s, x) => s + x, 0) / pool.length;
    out.p10[d] = quantile(pool, 0.1);
    out.p50[d] = quantile(pool, 0.5);
    out.p90[d] = quantile(pool, 0.9);
    out.min[d] = pool[0];
    out.max[d] = pool[pool.length - 1];
  }
  byKey = byKey || {};
  byKey[key] = out;
  climCache.set(values, byKey);
  return out;
}

/** Daily anomaly against the smoothed baseline mean for that day of year. */
export function anomalies(values, baseline) {
  const ti = getTimeIndex();
  const clim = dailyClimatology(values, baseline);
  const out = new Float64Array(ti.n);
  for (let i = 0; i < ti.n; i++) out[i] = values[i] - clim.mean[ti.doy[i]];
  return out;
}

/** Monthly totals/means for every (year, month), then the baseline percentiles per month. */
export function monthlyClimatology(values, how, baseline) {
  const ti = getTimeIndex();
  const series = resample(values, 0, ti.n - 1, "month", how);
  const perMonth = Array.from({ length: 13 }, () => []);
  series.x.forEach((ms, k) => {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    if (y >= baseline[0] && y <= baseline[1] && !Number.isNaN(series.y[k])) perMonth[d.getUTCMonth() + 1].push(series.y[k]);
  });
  return perMonth.map((arr) => {
    const s = arr.sort((a, b) => a - b);
    return { mean: s.length ? s.reduce((a, b) => a + b, 0) / s.length : NaN,
      p10: quantile(s, 0.1), p50: quantile(s, 0.5), p90: quantile(s, 0.9) };
  });
}

// ------------------------------------------------------------------ relationships
export function linreg(xs, ys) {
  let n = 0, sx = 0, sy = 0;
  for (let i = 0; i < xs.length; i++) {
    if (Number.isNaN(xs[i]) || Number.isNaN(ys[i])) continue;
    n++; sx += xs[i]; sy += ys[i];
  }
  if (n < 3) return null;
  const mx = sx / n, my = sy / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) {
    if (Number.isNaN(xs[i]) || Number.isNaN(ys[i])) continue;
    const dx = xs[i] - mx, dy = ys[i] - my;
    sxx += dx * dx; sxy += dx * dy; syy += dy * dy;
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r = sxy / Math.sqrt(sxx * syy);
  const resid = syy - slope * sxy;
  const se = Math.sqrt(resid / (n - 2) / sxx);
  const t = slope / se;
  return { n, slope, intercept, r, r2: r * r, se, p: 2 * (1 - normalCdf(Math.abs(t))) };
}

export function pearson(xs, ys) {
  const fit = linreg(xs, ys);
  return fit ? fit.r : NaN;
}

function ranks(a, mask) {
  const idx = [];
  for (let i = 0; i < a.length; i++) if (mask[i]) idx.push(i);
  idx.sort((p, q) => a[p] - a[q]);
  const r = new Float64Array(a.length).fill(NaN);
  let k = 0;
  while (k < idx.length) {
    let j = k;
    while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[k]]) j++;
    const avg = (k + j) / 2 + 1;
    for (let m = k; m <= j; m++) r[idx[m]] = avg;
    k = j + 1;
  }
  return r;
}

export function spearman(xs, ys) {
  const mask = Array.from(xs, (x, i) => !Number.isNaN(x) && !Number.isNaN(ys[i]));
  return pearson(ranks(xs, mask), ranks(ys, mask));
}

export function normalCdf(z) {
  // Abramowitz & Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
    * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** "Nice" histogram bins over the finite values. */
export function histogram(values, target = 30) {
  const s = sortedFinite(values);
  if (!s.length) return { edges: [], counts: [] };
  const lo = s[0], hi = s[s.length - 1];
  const raw = (hi - lo) / target || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((c) => c >= raw);
  const start = Math.floor(lo / step) * step;
  const nb = Math.max(1, Math.ceil((hi - start) / step + 1e-9));
  const counts = new Array(nb).fill(0);
  for (const x of s) counts[Math.min(nb - 1, Math.floor((x - start) / step))]++;
  const edges = Array.from({ length: nb + 1 }, (_, k) => +(start + k * step).toFixed(10));
  return { edges, counts, step };
}

/** Per-year count of days meeting a condition, and the longest run. */
export function thresholdByYear(values, test, yearFrom, yearTo) {
  const ti = getTimeIndex();
  const out = new Map();
  let run = 0, lastYear = null;
  for (let i = 0; i < ti.n; i++) {
    const y = ti.year[i];
    if (y < yearFrom || y > yearTo) continue;
    if (y !== lastYear) { run = 0; lastYear = y; }
    if (!out.has(y)) out.set(y, { year: y, days: 0, longest: 0, valid: 0, total: 0 });
    const rec = out.get(y);
    rec.total++;
    const x = values[i];
    if (Number.isNaN(x)) { run = 0; continue; }
    rec.valid++;
    if (test(x)) { rec.days++; run++; if (run > rec.longest) rec.longest = run; } else run = 0;
  }
  return [...out.values()];
}
