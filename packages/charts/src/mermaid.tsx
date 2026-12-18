import { useState, useEffect, useRef, type CSSProperties } from "react";
import DOMPurify from "dompurify";
import { Button } from "@eacsu/mina-ui";
import { watchChartPalette, type chartPalette } from "./charts/appearance.js";
import { downloadFile } from "./charts/export.js";
import { GraphViewport } from "./viewport.js";
import { Notice } from "./workbench.js";

export interface MermaidRendererProps {
  source: string;
  title?: string;
  height?: CSSProperties["height"];
  timeoutMs?: number;
  onError?: (message: string) => void;
  createWorker?: () => Worker;
}
export function checkMermaid(source: string) {
  if (source.length > 50000) throw Error("源码超过 50,000 字符");
  if (
    /^\s*---|%%\s*\{|^\s*(?:click|linkStyle|classDef|style)\s+|(?:https?:|javascript:|data:|url\s*\(|@import|<\s*(?:script|img|image|iframe|foreignObject))/im.test(
      source,
    )
  )
    throw Error("为保证安全，请移除配置指令、外部资源或自定义样式");
}
function sanitize(raw: string) {
  if (!raw || raw.length > 8000000) throw Error("图形为空或超过大小限制");
  const safe = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: [
      "style",
      "script",
      "foreignObject",
      "image",
      "a",
      "use",
      "animate",
      "set",
      "feImage",
    ],
    FORBID_ATTR: ["href", "xlink:href", "src"],
    RETURN_DOM_FRAGMENT: true,
  });
  const root = safe.querySelector("svg");
  if (!root) throw Error("未生成有效的 SVG");
  for (const el of [root, ...root.querySelectorAll("*")]) {
    for (const attr of [...el.attributes]) {
      if (
        !/^(?:style|fill|stroke|filter|clip-path|mask|cursor|marker.*|font-family)$/i.test(
          attr.name,
        )
      )
        continue;
      if (
        /url\s*\(\s*['"]?(?!#)|@|\\|\/\*|expression\s*\(|(?:https?|data|javascript):/i.test(
          attr.value,
        )
      )
        el.removeAttribute(attr.name);
    }
  }
  const [, , width, height] = String(root.getAttribute("viewBox"))
    .trim()
    .split(/[ ,]+/)
    .map(Number);
  if (!Number.isFinite(width + height) || width <= 0 || height <= 0)
    throw Error("图形尺寸无效");
  root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  root.querySelectorAll(".node.default rect").forEach((rect) => {
    if (!rect.hasAttribute("rx")) rect.setAttribute("rx", "6");
  });
  const blob = new Blob([new XMLSerializer().serializeToString(root)], {
    type: "image/svg+xml",
  });
  return { blob, width, height, url: URL.createObjectURL(blob) };
}
export function MermaidRenderer({
  source,
  title = "Mermaid 图形",
  height = 400,
  timeoutMs = 12000,
  onError,
  createWorker,
}: MermaidRendererProps) {
  const host = useRef<HTMLDivElement>(null);
  const [palette, theme] = useState<ReturnType<typeof chartPalette>>();
  const [result, set] = useState<ReturnType<typeof sanitize>>();
  const [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [code, show] = useState(false),
    [attempt, retry] = useState(0),
    [full, expand] = useState(false);
  const notify = useRef(onError);
  notify.current = onError;
  useEffect(() => watchChartPalette(host.current!, theme), []);
  useEffect(() => {
    if (!full) return;
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") expand(false);
    }
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [full]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );
  useEffect(() => {
    if (!palette || !source.trim()) return;
    let worker: Worker | undefined, timer: ReturnType<typeof setTimeout>;
    function stop() {
      worker?.terminate();
      clearTimeout(timer);
    }
    function problem(e: unknown) {
      stop();
      const message = e instanceof Error ? e.message : String(e);
      fail(message);
      setBusy(false);
      notify.current?.(message);
    }
    fail("");
    setBusy(true);
    const debounce = setTimeout(() => {
      try {
        checkMermaid(source);
        worker =
          createWorker?.() ??
          new Worker(new URL("./mermaid-worker.js", import.meta.url), {
            type: "module",
          });
        worker.onmessage = ({ data }) => {
          stop();
          if (data.error) {
            problem(data.error);
            return;
          }
          try {
            set(sanitize(data.svg));
            setBusy(false);
          } catch (e) {
            problem(e);
          }
        };
        worker.onerror = (e) =>
          problem(
            e.message || "渲染线程加载失败，请检查 mermaid@13 和 Worker 配置",
          );
        timer = setTimeout(() => problem("渲染超时，请精简图形"), timeoutMs);
        worker.postMessage({ palette, source });
      } catch (e) {
        problem(e);
      }
    }, 180);
    return () => {
      clearTimeout(debounce);
      stop();
    };
  }, [source, palette, attempt, timeoutMs, createWorker]);
  return (
    <div ref={host} className="mc-work mc-mermaid" data-full={full}>
      <div className="mc-tools">
        <Button selected={code} variant="ghost" onClick={() => show(!code)}>
          {code ? "查看图形" : "查看源码"}
        </Button>
        <Button variant="ghost" onClick={() => expand(!full)}>
          {full ? "退出全屏" : "全屏预览"}
        </Button>
        <Button
          variant="ghost"
          disabled={!source.trim() || busy || !!error || !result}
          onClick={() => result && downloadFile(result.blob, "mermaid.svg")}
        >
          导出 SVG
        </Button>
        {busy && source.trim() && <span role="status">渲染中…</span>}
      </div>
      {code ? (
        <pre>{source}</pre>
      ) : !source.trim() ? (
        <Notice message="请输入 Mermaid 源码" />
      ) : error ? (
        <Notice error message={error} retry={() => retry(attempt + 1)} />
      ) : result ? (
        <GraphViewport
          sceneLabel={title}
          resetKey={result}
          width={result.width}
          height={result.height}
          viewHeight={full ? "calc(100dvh - 150px)" : height}
        >
          {() => (
            <img
              draggable={false}
              alt={title}
              src={result.url}
              width={result.width}
              height={result.height}
              style={{
                display: "block",
                maxWidth: "none",
                pointerEvents: "none",
              }}
            />
          )}
        </GraphViewport>
      ) : null}
    </div>
  );
}
