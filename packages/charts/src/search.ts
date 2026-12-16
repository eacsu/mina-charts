import { type VisualPanel, panelTitle } from "./charts/model.js";
export function panelSearch(value: string) {
  const filter = value.trim();
  const fields = (panel: VisualPanel) => [panelTitle(panel), panel.metric, panel.group];
  if (filter.startsWith("/") && filter.endsWith("/") && filter.length > 1) {
    try {
      const expression = new RegExp(filter.slice(1, -1), "i");
      return { match: (panel: VisualPanel) => fields(panel).some((text) => expression.test(text)) };
    } catch {
      return { match: () => false, error: "正则表达式无效。" };
    }
  }
  const term = filter.toLowerCase();
  return { match: (panel: VisualPanel) => fields(panel).some((text) => text.toLowerCase().includes(term)) };
}
