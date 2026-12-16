import { useEffect, useRef, useState } from "react";
import type { TableData } from "./run-visual-data.js";

export type Template = () => Promise<unknown>;
export const tableLineTemplate: Template = async () => ({
  $schema: "https://vega.github.io/schema/vega-lite/v6.json",
  mark: "line",
  encoding: {
    x: { field: "x", type: "quantitative", axis: { tickCount: 5 } },
    y: { field: "y", type: "quantitative", axis: { tickCount: 5 } },
  },
});

export function VegaChart({ template, table }: { template: Template; table: TableData }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let closed = false;
    let cleanup: (() => void) | undefined;
    const read = async () => {
      const [{ default: embed }, spec] = await Promise.all([import("vega-embed"), template()]);
      if (closed) return;
      if (!spec || typeof spec !== "object") throw new Error("模板无效");
      type Specification = Parameters<typeof embed>[1];
      const values = table.data.map((row) =>
        Object.fromEntries(table.columns.map((column, index) => [column, row[index]])),
      );
      const result = await embed(
        element,
        {
          background: "transparent",
          // The SVG renderer resolves these in the actual host, including nested themes.
          config: {
            view: { stroke: "var(--mc-border)" },
            axis: {
              domainColor: "var(--mc-border-strong)",
              tickColor: "var(--mc-border-strong)",
              labelColor: "var(--mc-text-secondary)",
              titleColor: "var(--mc-text-primary)",
              gridColor: "var(--mc-border)",
            },
            legend: { labelColor: "var(--mc-text-secondary)", titleColor: "var(--mc-text-primary)" },
            title: { color: "var(--mc-text-primary)" },
            mark: { color: "var(--mc-accent-strong)" },
          },
          ...spec,
          data: { values },
          width: "container",
          height: "container",
          autosize: { type: "fit", contains: "padding" },
        } as Specification,
        { actions: false, defaultStyle: false, renderer: "svg" },
      );
      if (closed) result.finalize();
      else {
        const resize = new ResizeObserver(() => {
          if (element.clientWidth && element.clientHeight) {
            void result.view
              .width(element.clientWidth)
              .height(element.clientHeight)
              .resize()
              .runAsync()
              .catch((cause) => {
                if (!closed) setError((cause as Error).message);
              });
          }
        });
        resize.observe(element);
        cleanup = () => {
          resize.disconnect();
          result.finalize();
        };
        setError("");
      }
    };
    void read().catch((cause) => {
      if (!closed) setError((cause as Error).message);
    });
    return () => {
      closed = true;
      cleanup?.();
    };
  }, [template, table]);
  return (
    <>
      <div ref={host} className="run-local-chart" />
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
    </>
  );
}
