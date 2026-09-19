// The chart library with only what the portal draws: about half of the full
// ECharts file. Run it again after using a new chart type or component:
//
//   npm i --no-save echarts@6.1.0 esbuild
//   npx esbuild tools/echarts_bundle.mjs --bundle --minify --format=iife --legal-comments=none \
//     --banner:js="/* Apache ECharts 6.1.0, custom build (Apache-2.0). See ECHARTS-LICENSE */" \
//     --outfile=web/vendor/echarts-6.1.0.custom.min.js

import * as core from "echarts/core";
import { BarChart, BoxplotChart, CustomChart, EffectScatterChart, HeatmapChart, LineChart, ScatterChart } from "echarts/charts";
import {
  AxisPointerComponent, CalendarComponent, DataZoomSliderComponent, GraphicComponent, GridComponent, MarkLineComponent,
  MarkPointComponent, PolarComponent, TooltipComponent, VisualMapContinuousComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

core.use([
  BarChart, BoxplotChart, CustomChart, EffectScatterChart, HeatmapChart, LineChart, ScatterChart,
  AxisPointerComponent, CalendarComponent, DataZoomSliderComponent, GraphicComponent, GridComponent, MarkLineComponent,
  MarkPointComponent, PolarComponent, TooltipComponent, VisualMapContinuousComponent,
  CanvasRenderer,
]);

window.echarts = { init: core.init, getInstanceByDom: core.getInstanceByDom, graphic: core.graphic };
