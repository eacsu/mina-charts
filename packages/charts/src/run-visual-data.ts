export type VisualDefinition = {
  name: string;
  spec: string;
  fields: Record<string, string>;
  strings: Record<string, string>;
};
export function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export type TableData = { columns: string[]; data: unknown[][] };

export function readTable(value: unknown): TableData | undefined {
  const { columns, data } = asObject(value);
  if (!Array.isArray(columns) || !columns.every((cell) => typeof cell === "string") || !Array.isArray(data))
    return;
  return { columns, data: data.filter(Array.isArray) };
}

export function knownTableChart(spec: string) {
  return /^wandb\/(?:bar|scatter|line|lineseries|histogram|confusion_matrix|area-under-curve|metrics|silhouette_|residuals_plot|outliers|learning_curve|feature_importances|elbow|decision_boundaries|class_proportions|calibration)\/v\d+$/.test(
    spec,
  );
}
