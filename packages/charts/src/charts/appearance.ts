export function chartPalette(host: HTMLElement) {
  const style = getComputedStyle(host);
  // External engines need concrete colors even when host variables use light-dark().
  const dark =
    style.colorScheme === "dark" ||
    (style.colorScheme.includes("dark") && matchMedia("(prefers-color-scheme: dark)").matches);
  function color(name: string) {
    const raw = style.getPropertyValue(name).trim();
    const pair = /^light-dark\(\s*(#[\da-f]+)\s*,\s*(#[\da-f]+)\s*\)$/i.exec(raw);
    return pair ? pair[dark ? 2 : 1] : raw;
  }
  return {
    background: color("--mc-surface"),
    text: color("--mc-text-primary"),
    muted: color("--mc-text-secondary"),
    grid: color("--mc-border"),
    border: color("--mc-border-strong"),
    accent: color("--mc-accent-strong"),
    scheme: dark ? "dark" : "light",
  };
}

export function watchChartPalette(
  host: HTMLElement,
  update: (palette: ReturnType<typeof chartPalette>) => void,
) {
  let previous = "";
  const refresh = () => {
    const palette = chartPalette(host);
    const key = JSON.stringify(palette);
    // Plotly modifies its own style during relayout.
    if (key === previous) return;
    previous = key;
    update(palette);
  };
  const preference = matchMedia("(prefers-color-scheme: dark)");
  preference.addEventListener("change", refresh);
  const observer = new MutationObserver(refresh);
  for (let el: HTMLElement | null = host; el; el = el.parentElement)
    observer.observe(el, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
  refresh();
  return () => {
    observer.disconnect();
    preference.removeEventListener("change", refresh);
  };
}

export const barHoverCursor = { fill: "color-mix(in srgb, var(--mc-accent) 12%, transparent)" };
export const lineStrokeWidth = 1.5;
