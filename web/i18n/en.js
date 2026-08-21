// English catalog. A key missing here falls back to Spanish (see js/i18n.js),
// and tools/check_i18n.mjs reports it on every deploy.
import analysis from "./en/analysis.js";
import common from "./en/common.js";
import day from "./en/day.js";
import datos from "./en/datos.js";
import explore from "./en/explore.js";
import home from "./en/home.js";
import lab from "./en/lab.js";

export default { ...common, ...home, ...explore, ...lab, ...analysis, ...datos, ...day };
