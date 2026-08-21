// Spanish catalog: the source of truth. Every visible text has a key here.
import analysis from "./es/analysis.js";
import common from "./es/common.js";
import day from "./es/day.js";
import datos from "./es/datos.js";
import explore from "./es/explore.js";
import home from "./es/home.js";
import lab from "./es/lab.js";

export default { ...common, ...home, ...explore, ...lab, ...analysis, ...datos, ...day };
