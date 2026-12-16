import { useEffect, useState, useRef } from "react";
import { asObject, number } from "./run-visual-data.js";
import { chartPalette, watchChartPalette } from "./charts/appearance.js";
function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

const scrollbarStyles =
  ':root {\n  /* The Bokeh document also uses this sheet without the app\'s theme tokens. */\n  --scrollbar-thumb: var(--av-rampart-shade, #637774);\n  scrollbar-color: var(--scrollbar-thumb) transparent;\n}\n\n:root[data-theme="abyssus"] {\n  --scrollbar-thumb: var(--av-startrace);\n}\n\n:root, * {\n  scrollbar-width: thin;\n}\n\n@supports not (scrollbar-width: thin) {\n  @media not all and (forced-colors: active) {\n    ::-webkit-scrollbar {\n      width: 8px;\n      height: 8px;\n    }\n\n    ::-webkit-scrollbar-thumb {\n      background-color: var(--scrollbar-thumb);\n      border-radius: 4px;\n    }\n\n    ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner {\n      background: transparent;\n    }\n\n    ::-webkit-scrollbar-button {\n      display: none;\n    }\n  }\n}\n\n@media (forced-colors: active) {\n  :root, * {\n    scrollbar-color: auto;\n    scrollbar-width: auto;\n  }\n}\n';
const tooltipStyles =
  ".native-chart-tooltip,\n.recharts-default-tooltip,\n.bk-Tooltip,\n#vg-tooltip-element {\n  background: var(--bg-primary) !important;\n  background: color-mix(in srgb, var(--bg-primary) 84%, transparent) !important;\n  color: var(--text-primary) !important;\n  border: 1px solid var(--border-strong) !important;\n  border-radius: var(--av-radius-sm) !important;\n  box-shadow: 0 3px 12px color-mix(in srgb, var(--text-primary) 10%, transparent) !important;\n  padding: 7px 10px !important;\n  font-size: 12px;\n  line-height: 1.45;\n  max-inline-size: min(320px, calc(100vw - 40px));\n  white-space: normal !important;\n  overflow-wrap: anywhere;\n}\n\n@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {\n  .native-chart-tooltip,\n  .recharts-default-tooltip,\n  .bk-Tooltip,\n  #vg-tooltip-element {\n    -webkit-backdrop-filter: blur(10px);\n    backdrop-filter: blur(10px);\n  }\n}\n\n.native-chart-tooltip > strong { display: block; margin-block-end: 4px; font-weight: 600; }\n.native-chart-tooltip .tooltip-run-list {\n  display: grid; grid-template-columns: repeat(5, max-content) minmax(0, 1fr); row-gap: 2px;\n}\n.native-chart-tooltip .tooltip-run-row {\n  display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: baseline;\n}\n.native-chart-tooltip .tooltip-run-name { margin-inline-start: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.native-chart-tooltip :is(.tooltip-value, .tooltip-raw-value) {\n  display: grid; grid-template-columns: subgrid; font-variant-numeric: tabular-nums; white-space: nowrap;\n}\n.native-chart-tooltip .tooltip-value { grid-column: 1 / span 2; }\n.native-chart-tooltip .tooltip-raw-value { grid-column: 3 / span 3; color: var(--text-secondary); }\n.native-chart-tooltip .tooltip-raw-value:not(:empty) { margin-inline-start: 6px; }\n.native-chart-tooltip .tooltip-integer { text-align: end; }\n.native-chart-tooltip > p { margin: 0 0 3px; color: var(--text-secondary); }\n.recharts-default-tooltip :is(.recharts-tooltip-label, .recharts-tooltip-item),\n#vg-tooltip-element :is(.key, .value) { color: var(--text-primary) !important; }\n.bk-Tooltip { opacity: 1 !important; }\n";
function safeBokeh(value: unknown): boolean {
  if (Array.isArray(value)) return value.every(safeBokeh);
  if (typeof value !== "object" || value === null) return true;
  const record = asObject(value);
  if (
    [record.type, record.name].some(
      (text) =>
        typeof text === "string" &&
        /(?:CustomJS|OpenURL|AjaxDataSource|ServerSentDataSource|HTMLTemplateFormatter)/.test(text),
    )
  )
    return false;
  return Object.values(record).every(safeBokeh);
}

export function BokehChart({ href, runtime }: { href: string; runtime: string }) {
  const [frame, setFrame] = useState<{ html: string; href: string }>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState<{ href: string; result: string }>();
  const host = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const ready = status?.href === href && status.result === "ready";
  useEffect(() => {
    const frame = iframe.current;
    if (!ready || !frame) return;
    return watchChartPalette(frame, (palette) =>
      frame.contentWindow?.postMessage({ minaChartPalette: palette }, "*"),
    );
  }, [ready]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      const result = asObject(event.data).minaBokeh;
      if (event.source === iframe.current?.contentWindow && (result === "ready" || result === "failed")) {
        setStatus({ href, result });
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [href, runtime]);
  useEffect(() => {
    setError("");
    setStatus(undefined);
    setFrame(undefined);
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      const response = await fetch(href, { signal });
      if (!response.ok) throw new Error("未收到 Bokeh 数据。");
      const doc: unknown = await response.json();
      if (!safeBokeh(doc)) throw new Error("此 Bokeh 图包含无法预览的脚本或远程数据源。");
      const roots = items(asObject(doc).roots);
      if (!roots.length) throw new Error("此 Bokeh 文档没有可预览的图形。");
      const encoded = JSON.stringify(doc, (key, value: unknown) =>
        /(?:^|_)line_dash$/.test(key) ? [] : value,
      ).replaceAll("<", "\\u003c");
      const script = runtime.replace(/<\/script/gi, "<\\/script");
      const colors = JSON.stringify(chartPalette(host.current!)).replaceAll("<", "\\u003c");
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">
        <style>${scrollbarStyles}${tooltipStyles}
          :root{--av-radius-sm:6px}
          body{margin:4px;background:transparent;color:var(--text-primary)}
          html.fit-plot{overflow:hidden}#plot{width:100%}
          .bk-Tooltip{--tooltip-arrow-color:var(--border-strong)!important;--tooltip-arrow-inner-color:var(--surface)!important}
        </style></head><body><div id="plot"></div><script>${script}</script>
        <script>const doc=${encoded};
        const rootId=doc.roots[0].id;
        const page=document.documentElement;
        function applyTheme(model, colors) {
          page.style.colorScheme=colors.scheme;
          for (const [name, value] of Object.entries({
            "--surface":colors.background, "--text-primary":colors.text, "--text-secondary":colors.muted,
            "--border":colors.grid, "--border-strong":colors.border, "--bokeh-icon-color":colors.muted,
            "--bokeh-icon-color-disabled":colors.grid,
          })) page.style.setProperty(name,value);
          if (!model) return;
          for (const node of new Set([model, ...model.references()])) {
            const properties=node.properties;
            const theme={
              axis_line_color:colors.border, major_tick_line_color:colors.muted, minor_tick_line_color:colors.border,
              major_label_text_color:colors.muted, axis_label_text_color:colors.text,
              grid_line_color:colors.grid, minor_grid_line_color:colors.grid,
              label_text_color:colors.text, title_text_color:colors.text,
            };
            if (properties.x_range && properties.y_range) Object.assign(theme,{
              background_fill_color:colors.background, border_fill_color:colors.background,
              outline_line_color:colors.grid, border_line_color:colors.grid,
            });
            if (node.type==="Title") theme.text_color=colors.text;
            const patch=Object.fromEntries(Object.entries(theme).filter(([key]) => properties[key] && node[key]!=null));
            if (Object.keys(patch).length) node.setv(patch);
          }
        }
        const colors=${colors};
        applyTheme(null,colors);
        Promise.resolve().then(()=>Bokeh.embed.embed_item({doc,root_id:rootId,target_id:"plot"}))
          .then(views=>{
            const model=views.get_by_id(rootId)?.model;
            applyTheme(model,colors);
            window.addEventListener("message",event=>{
              if(event.source===parent && event.data?.minaChartPalette) applyTheme(model,event.data.minaChartPalette);
            });
            if(model?.properties.x_range && model.properties.y_range){
              const fit=()=>{
                const width=window.innerWidth-8, height=window.innerHeight-8;
                if(width>0 && height>0)model.setv({width,height,sizing_mode:"fixed",width_policy:"fixed",height_policy:"fixed",
                  min_width:null,min_height:null,max_width:null,max_height:null,aspect_ratio:null});
              };
              page.classList.add("fit-plot");
              fit();
              window.addEventListener("resize",fit);
            }
            parent.postMessage({minaBokeh:"ready"},"*");
          })
          .catch(()=>parent.postMessage({minaBokeh:"failed"},"*"));</script></body></html>`;
      if (!signal.aborted) {
        setFrame({ html, href });
        setError("");
      }
    }
    void read().catch((cause) => {
      if (!signal.aborted) setError((cause as Error).message);
    });
    return () => controller.abort();
  }, [href, runtime]);
  if (error) return <p className="notice">{error}</p>;
  const result = status?.href === href ? status.result : undefined;
  if (result === "failed") return <p className="notice">此 Bokeh 文档版本无法预览。</p>;
  return (
    <div ref={host}>
      {frame?.href === href ? (
        <iframe
          ref={iframe}
          data-status={result}
          className="run-advanced-frame"
          title="Bokeh 图表"
          sandbox="allow-scripts"
          srcDoc={frame.html}
        />
      ) : (
        <p className="notice" role="status">
          正在读取图形…
        </p>
      )}
    </div>
  );
}
