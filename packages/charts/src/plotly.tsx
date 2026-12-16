import { useEffect, useState, useRef } from "react";
import { asObject, number } from "./run-visual-data.js";
import { chartPalette, watchChartPalette } from "./charts/appearance.js";
function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function solidPlotlyLine(value: unknown): Record<string, unknown> {
  const record = asObject(value);
  const line = asObject(record.line);
  return line.dash === undefined ? record : { ...record, line: { ...line, dash: "solid" } };
}

export function PlotlyChart({ href }: { href: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const container = ref.current!;
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    let dispose: (() => void) | undefined;
    async function draw(element: HTMLElement) {
      const response = await fetch(href, { signal });
      if (!response.ok) throw new Error("读取图表失败");
      const { default: plotly } = await import("plotly.js-dist-min");
      if (signal.aborted) return;
      const payload = asObject(await response.json());
      const traces = items(payload.data)
        .map(solidPlotlyLine)
        .filter(
          (trace) =>
            Object.keys(trace).length &&
            !/(map|geo|choropleth)/i.test(String(trace.type ?? "")) &&
            !trace.source,
        );
      if (!traces.length) throw new Error("此 Plotly 文件没有可绘制的序列。");
      const layout = asObject(payload.layout);
      const colors = chartPalette(element);
      const { images: _images, template: _template, ...safeLayout } = layout;
      void _images;
      void _template;
      const margins = asObject(layout.margin);
      await plotly.newPlot(
        element,
        traces,
        {
          ...safeLayout,
          shapes: items(layout.shapes).map(solidPlotlyLine),
          autosize: true,
          width: undefined,
          height: undefined,
          margin: {
            ...margins,
            t: number(margins.t) ?? (layout.title ? 40 : 16),
            b: number(margins.b) ?? 40,
          },
          paper_bgcolor: colors.background,
          plot_bgcolor: colors.background,
          font: { ...asObject(layout.font), color: colors.text },
        },
        {
          responsive: true,
          displaylogo: false,
          showLink: false,
          modeBarButtonsToRemove: ["sendDataToCloud"],
        },
      );
      const resize = new ResizeObserver(() => {
        if (element.clientWidth && element.clientHeight) void plotly.Plots.resize(element).catch(() => {});
      });
      resize.observe(element);
      const axisNames = new Set([
        ...Object.keys(safeLayout).filter((key) => /^(x|y)axis\d*$/.test(key)),
        ...traces.flatMap((trace) =>
          Array.isArray(trace.x) || Array.isArray(trace.y)
            ? [
                String(trace.xaxis ?? "x").replace(/^x/, "xaxis"),
                String(trace.yaxis ?? "y").replace(/^y/, "yaxis"),
              ]
            : [],
        ),
      ]);
      const stopTheme = watchChartPalette(element, (colors) => {
        const rgb = colors.background
          .slice(1)
          .match(/.{2}/g)
          ?.map((channel) => parseInt(channel, 16))
          .join(",");
        const axisStyles = [...axisNames].flatMap((axis) => [
          [axis + ".gridcolor", colors.grid],
          [axis + ".zerolinecolor", colors.border],
          [axis + ".linecolor", colors.border],
          [axis + ".tickfont.color", colors.muted],
          [axis + ".title.font.color", colors.text],
        ]);
        void plotly
          .relayout(element, {
            paper_bgcolor: colors.background,
            plot_bgcolor: colors.background,
            "font.color": colors.text,
            "hoverlabel.bgcolor": rgb ? "rgba(" + rgb + ",0.84)" : colors.background,
            "hoverlabel.bordercolor": colors.border,
            "hoverlabel.font.color": colors.text,
            ...Object.fromEntries(axisStyles),
          })
          .catch(() => {});
      });
      return () => {
        stopTheme();
        resize.disconnect();
        plotly.purge(element);
      };
    }
    void draw(container)
      .then((cleanup) => {
        if (signal.aborted) cleanup?.();
        else {
          dispose = cleanup;
          setError("");
        }
      })
      .catch((cause) => {
        if (!signal.aborted) setError((cause as Error).message);
      });
    return () => {
      controller.abort();
      dispose?.();
    };
  }, [href]);
  return (
    <>
      <div className="mc-plotly" ref={ref} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
