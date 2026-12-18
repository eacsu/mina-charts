import type { chartPalette } from "./charts/appearance.js";
self.onmessage = async ({
  data,
}: {
  data: { source: string; palette: ReturnType<typeof chartPalette> };
}) => {
  try {
    const { createMermaid } = await import("mermaid").catch(() => {
      throw Error("无法加载 Mermaid，请安装 mermaid@13 并检查工作线程配置");
    });
    const api = createMermaid(),
      p = data.palette;
    const config = {
      theme: "base" as const,
      securityLevel: "strict" as const,
      htmlLabels: false,
      startOnLoad: false,
      themeVariables: {
        fontFamily: "Inter, Noto Sans SC, system-ui, sans-serif",
        fontSize: "14px",
        darkMode: p.scheme === "dark",
        background: p.background,
        primaryColor: p.background,
        primaryBorderColor: p.border,
        primaryTextColor: p.text,
        nodeBorder: p.border,
        nodeTextColor: p.text,
        mainBkg: p.background,
        textColor: p.text,
        lineColor: p.muted,
        arrowheadColor: p.muted,
        secondaryColor: p.grid,
        secondaryTextColor: p.text,
        tertiaryColor: p.background,
        clusterBkg: p.background,
        clusterBorder: p.border,
        edgeLabelBackground: p.background,
        actorBkg: p.background,
        actorBorder: p.border,
        actorTextColor: p.text,
        signalColor: p.muted,
        signalTextColor: p.text,
        taskBkgColor: p.accent,
        taskTextColor: p.text,
        gridColor: p.border,
        dropShadow: "none",
      },
    };
    api.initialize(config);
    const result = await api.render("mina", data.source);
    self.postMessage({ svg: result.svg });
  } catch (reason) {
    self.postMessage({
      error: reason instanceof Error ? reason.message : String(reason),
    });
  }
};
export {};
