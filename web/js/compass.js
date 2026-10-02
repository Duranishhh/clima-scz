// The antique compass behind every wind circle: a graduated ring like the
// border of an old nautical chart, an eight-pointed star under the data, and
// the directions in blackletter. All circles of the portal share it.
//
// It is drawn with two ECharts custom series on the same polar system as the
// data, so it follows the circle's real centre and radius at any size.

import { alpha } from "./charts.js";
import { DIRS, fmtNum } from "./data.js";

const RAD = Math.PI / 180;
const FONT = "Compass, 'Bricolage Grotesque', serif";

/** Make sure the compass letters are loaded: a canvas does not wait for fonts. */
export const loadCompassFont = () => document.fonts.load("700 18px Compass", "NESOW").catch(() => {});

/** Round axis for the circle: 3 to 5 rings ending just above the largest value. */
function rings(max) {
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw * 0.95);
  return { step, max: Math.ceil(max / step - 0.02) * step };
}

/**
 * Turn a polar chart option into a compass. The data series must already be in
 * option.series; `all16` writes the 16 directions instead of 8.
 */
export function applyCompass(option, t, { max, unit = "", radius = "72%", inner = "0%", center = ["50%", "50%"], all16 = false }) {
  const { step, max: top } = rings(max);
  option.polar = { radius: [inner, radius], center };
  option.angleAxis = { ...option.angleAxis, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false },
    splitLine: { show: true, lineStyle: { color: alpha(t.brass, 0.2) } } };
  option.radiusAxis = { ...option.radiusAxis, type: "value", min: 0, max: top, interval: step, axisLine: { show: false }, axisTick: { show: false },
    axisLabel: { show: false }, splitLine: { lineStyle: { color: alpha(t.brass, 0.3) } } };

  const at = (c, r, deg) => [c.cx + r * Math.sin(deg * RAD), c.cy - r * Math.cos(deg * RAD)];
  const common = { type: "custom", coordinateSystem: "polar", data: [[0, 0]], silent: true, tooltip: { show: false }, clip: false, animation: false };

  const under = (params) => {
    const c = params.coordSys, R = c.r, kids = [];
    const ring = (r, w, o = 1) => kids.push({ type: "circle", shape: { cx: c.cx, cy: c.cy, r }, style: { fill: null, stroke: t.brass, lineWidth: w, opacity: o } });
    // star: each point is half filled and half hollow, as engravers shaded them
    for (const [first, len, width] of [[45, 0.6, 0.15], [0, 0.94, 0.2]]) {
      for (let a = first; a < 360; a += 90) {
        const tip = at(c, R * len, a), l = at(c, R * width, a - 45), r = at(c, R * width, a + 45), o = [c.cx, c.cy];
        kids.push({ type: "polygon", shape: { points: [o, tip, l] }, style: { fill: t.brass, opacity: t.starFill } });
        kids.push({ type: "polygon", shape: { points: [o, tip, r] }, style: { fill: t.surface, stroke: t.brass, lineWidth: 0.8, opacity: t.starFill * 2.2 } });
      }
    }
    // graduated border: alternating 10° blocks between two lines, with marks outside
    ring(R + 3, 1.2); ring(R + 9, 1.8);
    for (let d = 0; d < 360; d += 20) {
      kids.push({ type: "sector", shape: { cx: c.cx, cy: c.cy, r0: R + 3, r: R + 9, startAngle: (d - 90) * RAD, endAngle: (d - 80) * RAD }, style: { fill: t.brass } });
    }
    for (let d = 0; d < 360; d += 22.5) {
      const [x1, y1] = at(c, R + 9, d), [x2, y2] = at(c, R + (d % 45 ? 12 : 15), d);
      kids.push({ type: "line", shape: { x1, y1, x2, y2 }, style: { stroke: t.brass, lineWidth: d % 90 ? 1.2 : 2 } });
    }
    return { type: "group", children: kids };
  };

  const over = (params) => {
    const c = params.coordSys, R = c.r, kids = [];
    DIRS.forEach((name, k) => {
      if (k % 2 && !all16) return;
      const size = k % 4 === 0 ? 25 : k % 2 === 0 ? 16 : 11.5;
      // wide labels at the sides need more room than at the top and bottom
      const half = Math.abs(Math.sin(k * 22.5 * RAD)) * name.length * size * 0.33 + Math.abs(Math.cos(k * 22.5 * RAD)) * size * 0.42;
      const [x, y] = at(c, R + 17 + half, k * 22.5);
      kids.push({ type: "text", x, y, style: { text: name, font: `700 ${size}px ${FONT}`, fill: k % 4 === 0 ? t.text : t.brass, align: "center", verticalAlign: "middle" } });
    });
    // ring values toward the east-north-east, where almost no wind comes from
    for (let v = step; v < top - step / 2; v += step) { // the last ring is the border itself
      const [x, y] = at(c, (R * v) / top - 1, 67.5);
      kids.push({ type: "text", x, y, style: { text: `${fmtNum(v, Number.isInteger(v) ? 0 : 1)}${unit}`, font: `500 10px ${t.font}`, fill: t.text2,
        align: "center", verticalAlign: "middle", backgroundColor: t.surface, padding: [1, 3] } });
    }
    return { type: "group", children: kids };
  };
  option.series.push({ ...common, name: "compass", renderItem: under, z: 0 }, { ...common, name: "compass-text", renderItem: over, z: 6 });
  return option;
}
