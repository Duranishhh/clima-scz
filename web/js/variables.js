// How each variable is drawn by default: [chart type, palette slot].
//
// Types: l line, a area, b bars, p points, s steps.
// Slots: 0 Piraí blue, 1 sun amber, 2 toborochi pink, 3 yellow, 4 cyan, 5 red, 6 violet, 7 green.
//
// The choice follows what people expect from weather charts: red for the daily
// high, a cool colour for the low, blue bars for rain, yellow for the sun,
// green for moisture that plants see. Quantities that add up (rain, rainy
// hours, sunshine, evapotranspiration) are bars; shares and stocks (humidity,
// clouds, soil water) are areas; states (temperature, wind, pressure) are lines.
//
// Wind is pink and not the usual purple on purpose: next to the blue of rain,
// purple is indistinguishable for people with red-green colour blindness
// (ΔE 0.9; pink gives 12 or more). The most common combinations were checked
// with a palette validator in both themes.

const STYLE = {
  t_mean: "l1", t_max: "l5", t_min: "l4", t_range: "a3",
  at_mean: "l2", at_max: "l2", at_min: "l6", wb_mean: "l7", wb_max: "l7",
  rh_mean: "a4", rh_max: "l4", rh_min: "l4", dp_mean: "l7", dp_max: "l7", dp_min: "l7",
  vpd_mean: "a1", vpd_max: "a5", tcwv_mean: "a0",
  p_sum: "b0", p_hours: "b4", p_max_1h: "b6",
  ws_mean: "l2", ws_max: "l2", wg_max: "l6", wd_dom: "p7", ws100_mean: "l2", ws100_max: "l2", wd100_dom: "p7",
  pmsl_mean: "l6", pmsl_max: "l6", pmsl_min: "l6", psfc_mean: "l6",
  cc_mean: "a6", ccl_mean: "a0", ccm_mean: "a4", cch_mean: "a6",
  sw_sum: "a3", dir_sum: "a1", dif_sum: "a4", dni_sum: "a5", toa_sum: "l6", kt: "l3", sun_hours: "b3", daylight_hours: "l1",
  st_0_7: "l5", st_7_28: "l1", st_28_100: "l2", st_100_255: "l6",
  sm_0_7: "a4", sm_7_28: "a0", sm_28_100: "a7", sm_100_255: "a6",
  et0_sum: "b1", wbal: "b7", lw_mean: "a4",
  blh_mean: "a6", blh_max: "a6",
  // measured at the airports: Viru Viru amber and El Trompillo pink, as in the analysis
  vv_t_max: "l1", vv_t_min: "l1", vv_t_mean: "l1", vv_rh_mean: "l1", vv_p_sum: "b1", vv_smoke: "b1", vv_fog: "b4", vv_storm: "b6",
  et_t_max: "l2", et_p_sum: "b2",
};

/** Default chart type of a variable. A variable not listed gets one from how it is aggregated. */
export function defaultType(v) {
  if (STYLE[v.id]) return STYLE[v.id][0];
  return v.kind === "direction" ? "p" : v.resample === "sum" ? "b" : "l";
}

/** Default palette slot, or the first free one if another variable already uses it. */
export function defaultColor(v, used = new Set()) {
  const own = STYLE[v.id] ? +STYLE[v.id][1] : 0;
  if (!used.has(own)) return own;
  // the most distinct slots first
  for (const k of [0, 1, 2, 7, 5, 4, 3, 6]) if (!used.has(k)) return k;
  return own;
}
