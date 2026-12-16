import { BokehChart } from "@eacsu/mina-charts/bokeh";
import runtime from "@bokeh/bokehjs/build/js/bokeh.min.js?raw";
export default function Example() {
  return <BokehChart href="./bokeh.json" runtime={runtime} />;
}
