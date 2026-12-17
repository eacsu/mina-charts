import { Button, Checkbox, Dialog, DialogSplit, Field, Input, SearchInput, Select, Slider, Tabs } from "@eacsu/mina-ui";
import { useId, useState, type ReactNode } from "react";
import type { Run } from "./charts/data.js";
import { usePanelData } from "./panel-data.js";
import { makeMetric, panelRuns, type RawSeries } from "./charts/data.js";
import { parseExpression } from "./charts/expression.js";
import { VisualIcon } from "./charts/icon.js";
import {
  chartRangeKey,
  isChartRangeKey,
  panelTitle,
  panelXRangeKey,
  resolveChartSettings,
  validAxisRange,
  type AxisRange,
  type ChartDefaults,
  type ChartSettings,
  type PanelOptions,
  type ProjectChartRanges,
  type VisualPanel,
} from "./charts/model.js";
import { MetricChart } from "./charts/panel.js";
import { isSmoothingMethod, smoothingSize, type Smoothing } from "./charts/smoothing.js";

export function Modal({ title, children, onClose, fullscreen = false }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  fullscreen?: boolean;
}) {
  return (
    <Dialog
      title={title}
      open
      size={fullscreen ? "fullscreen" : "lg"}
      onOpenChange={(open) => { if (!open) onClose(); }}
    >
      <div className={fullscreen ? "mc-dialog-content mc-full" : "mc-dialog-content"}>
        {children}
      </div>
    </Dialog>
  );
}

const smoothingLabels = {
  ema: "指数移动平均（EMA）",
  time: "时间加权 EMA",
  average: "滑动平均",
  gaussian: "高斯平滑",
};

function SmoothingFields({
  value,
  inherited,
  onChange,
}: {
  value?: Smoothing;
  inherited?: Smoothing;
  onChange: (value?: Smoothing) => void;
}) {
  const method = !value ? "inherit" : value.smoothing === 0 ? "none" : (value.smoothingMethod ?? "ema");
  const size = isSmoothingMethod(method) ? smoothingSize(method) : 100;
  const limit = size === 100 && value?.smoothing !== 1 ? 99 : size;
  const amount = Math.max(1, Math.round((value?.smoothing ?? 0) * size));
  const amountLabel =
    method === "average" ? "窗口半径（采样点）" : method === "gaussian" ? "标准差（采样点）" : "平滑强度";
  return (
    <div className="smoothing-fields">
      <label>
        平滑方式
        <Select
          label="平滑方式"
          value={method}
          options={[
            ...(inherited ? [{ value: "inherit", label: "继承项目设置" }] : []),
            { value: "none", label: "关闭" },
            ...(["time", "average", "gaussian", "ema"] as const).map((value) => ({
              value, label: smoothingLabels[value],
            })),
          ]}
          onValueChange={(next) => {
            if (next === "inherit") onChange(undefined);
            else if (isSmoothingMethod(next))
              onChange({
                smoothingMethod: next,
                smoothing:
                  next === "average" ? 3 / smoothingSize(next)
                  : next === "gaussian" ? 2 / smoothingSize(next)
                  : 0.6,
              });
            else onChange({ smoothing: 0 });
          }}
        />
      </label>
      {method === "inherit" && inherited && (
        <p>
          当前项目使用{inherited.smoothing ? smoothingLabels[inherited.smoothingMethod ?? "ema"] : "原始曲线"}
          。
        </p>
      )}
      {isSmoothingMethod(method) && (
        <label className="smoothing-strength">
          <span>
            {amountLabel}
            <output>
              {amount}
              {size === 100 ? "%" : ""}
            </output>
          </span>
          <Slider
            min={1}
            max={limit}
            step={1}
            value={amount}
            onChange={(event) =>
              onChange({ smoothingMethod: method, smoothing: event.target.valueAsNumber / size })
            }
          />
        </label>
      )}
    </div>
  );
}

function axisLabel(axis: ChartSettings["axis"], field?: string) {
  if (axis === "field") return field ?? "指标";
  return axis === "timestamp" ? "实际时间（毫秒）" : "Step";
}

function AxisPicker({
  axis,
  field,
  metrics,
  label,
  inherited,
  onChange,
}: {
  axis?: ChartSettings["axis"];
  field?: string;
  metrics: string[];
  label: string;
  inherited?: ChartDefaults;
  onChange: (axis?: ChartSettings["axis"], field?: string) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = [...new Set(metrics)].filter(
    (name) => name !== "" && name !== field && name.toLowerCase().includes(query),
  );
  return (
    <>
      <Select
        label={label}
        value={axis ?? "inherit"}
        options={[
          ...(inherited ? [{ value: "inherit", label: `跟随页面设置（${axisLabel(inherited.axis, inherited.axisField)}）` }] : []),
          { value: "globalStep", label: "Step" },
          { value: "timestamp", label: "实际时间（毫秒）" },
          { value: "field", label: "指标" },
        ]}
        onValueChange={(value) => {
          const next = value === "inherit" ? undefined : value as ChartSettings["axis"];
          setSearch("");
          onChange(next, next === "field" && inherited?.axis === "field" ? inherited.axisField : undefined);
        }}
      />
      {axis === "field" && (
        <>
          <label>
            搜索横轴指标
            <SearchInput value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <Field label="横轴指标" renderControl={(control) => (
            <Select {...control}
              value={field ?? ""}
              placeholder={matches.length ? "选择指标" : "没有匹配的指标"}
              disabled={!field && !matches.length}
              onValueChange={(value) => onChange("field", value)}
              options={(field ? [field, ...matches] : matches).map((value) => ({ value, label: value }))}
            />
          )} />
        </>
      )}
    </>
  );
}

export function ChartDefaultsDialog({
  defaults,
  metrics,
  onApply,
  onClose,
}: {
  defaults: ChartDefaults;
  metrics: string[];
  onApply: (
    axis: ChartSettings["axis"],
    field: string | undefined,
    smoothing: Smoothing,
    ranges: ProjectChartRanges,
  ) => void;
  onClose: () => void;
}) {
  const [smoothing, setSmoothing] = useState<Smoothing>(() => ({
    smoothing: defaults.smoothing,
    smoothingMethod: defaults.smoothingMethod,
  }));
  const [axis, setAxis] = useState(defaults.axis);
  const [field, setField] = useState(defaults.axisField);
  const key = chartRangeKey(axis, field);
  const [ranges, setRanges] = useState<ProjectChartRanges>(() => defaults.projectRanges ?? {});
  const [error, setError] = useState("");
  const formId = useId();
  const rangeFields = (key: keyof ProjectChartRanges, label: string) => (
    <div className="field-pair">
      {(["min", "max"] as const).map((bound) => (
        <label key={bound}>
          {bound === "min" ? "最小值" : "最大值"}
          <Input
            type="number"
            numberStyle="plain"
            step="any"
            aria-label={label + (bound === "min" ? "最小值" : "最大值")}
            placeholder="自动"
            value={ranges[key]?.[bound] ?? ""}
            onChange={(event) => {
              const value = event.target.value === "" ? undefined : event.target.valueAsNumber;
              setError("");
              setRanges((current) => ({ ...current, [key]: { ...current[key], [bound]: value } }));
            }}
          />
        </label>
      ))}
    </div>
  );
  return (
    <Dialog title="图表设置" open width={720} height={600} mobileFullscreen
      onOpenChange={(open) => { if (!open) onClose(); }}
      footer={<>
        <div className="mc-panel-feedback">{error && <p role="alert">{error}</p>}</div>
        <Button onClick={onClose}>取消</Button>
        <Button type="submit" form={formId} variant="primary">应用</Button>
      </>}>
      <form id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (!key) {
            setError("请选择横轴指标");
            return;
          }
          const invalid = Object.keys(ranges).find(
            (key) => isChartRangeKey(key) && !validAxisRange(ranges[key] ?? {}),
          );
          if (invalid) {
            const invalidField = invalid.startsWith("field:") ? invalid.slice(6) : undefined;
            const invalidAxis = invalidField ? "field" : invalid === "timestamp" ? "timestamp" : "globalStep";
            setError(
              `${invalid === "y" ? "纵轴" : axisLabel(invalidAxis, invalidField) + "横轴"}的最小值须小于最大值`,
            );
            if (invalid !== "y") {
              setAxis(invalidAxis);
              setField(invalidField);
            }
            return;
          }
          onApply(axis, field, smoothing, ranges);
          onClose();
        }}
      >
        <div className="mc-panel-form">
          <SmoothingFields
            value={smoothing}
            onChange={(next) => {
              if (next) setSmoothing(next);
            }}
          />
          <p>平滑与坐标范围由看板内各面板共享，单个面板可覆盖。范围留空时自动计算。</p>
          <fieldset className="settings-axis">
            <legend>横轴</legend>
            <AxisPicker
              axis={axis}
              field={field}
              metrics={metrics}
              label="当前页面的横轴"
              onChange={(next, field) => {
                setAxis(next ?? "globalStep");
                setField(field);
                setError("");
              }}
            />
            {key && rangeFields(key, "横轴")}
          </fieldset>
          <fieldset className="settings-axis">
            <legend>纵轴</legend>
            {rangeFields("y", "纵轴")}
          </fieldset>
        </div>
      </form>
    </Dialog>
  );
}

function MetricPicker({
  values,
  metrics,
  onChange,
}: {
  values: string[];
  metrics: string[];
  onChange: (values: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = metrics.filter((name) => !query || name.toLowerCase().includes(query));
  return (
    <fieldset className="metric-picker">
      <legend>纵轴指标</legend>
      <ul aria-label="已选指标">
        {values.map((name) => (
          <li key={name} title={name}>
            <span>{name}</span>
            {values.length > 1 && (
              <button
                type="button"
                className="icon-button"
                aria-label={`移除指标 ${name}`}
                onClick={() => onChange(values.filter((value) => value !== name))}
              >
                <VisualIcon name="close" size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <details>
        <summary>
          选择指标 <VisualIcon name="chevron" size={14} />
        </summary>
        <label>
          <SearchInput
            aria-label="搜索指标"
            placeholder="搜索指标"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="metric-picker-options" role="group" aria-label="可选指标">
          {matches.map((name) => {
            const checked = values.includes(name);
            return (
              <label key={name} title={name}>
                <Checkbox
                  checked={checked}
                  disabled={checked ? values.length === 1 : values.length >= 12}
                  onChange={() =>
                    onChange(checked ? values.filter((value) => value !== name) : [...values, name])
                  }
                />
                <span>{name}</span>
              </label>
            );
          })}
          {!matches.length && <p role="status">没有匹配的指标。</p>}
        </div>
      </details>
    </fieldset>
  );
}

export function SettingsDialog<T extends VisualPanel>({
  panel,
  runs,
  defaults,
  metrics,
  axisMetrics = metrics,
  onClose,
  onApply,
}: {
  panel: T;
  runs: Run[];
  defaults: ChartDefaults;
  metrics: string[];
  axisMetrics?: string[];
  onClose: () => void;
  onApply: (panel: T) => void;
}) {
  const [draft, setDraft] = useState<PanelOptions>(panel.options);
  const [error, setError] = useState("");
  const edited = { ...panel, options: draft };
  const settings = resolveChartSettings(defaults, draft);
  const xRangeAxis = chartRangeKey(settings.axis, settings.axisField);
  const savedRangeAxis = panelXRangeKey(draft, xRangeAxis);
  const showXOverride = savedRangeAxis === xRangeAxis;
  const chosenRuns = panelRuns(runs, settings.maxRuns);
  const { raw, loading, error: readError } = usePanelData(edited, chosenRuns, settings);
  const metric = makeMetric(edited, chosenRuns, raw, settings);
  const update = <K extends keyof PanelOptions>(key: K, value: PanelOptions[K]) => {
    setError("");
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const numberField = (label: string, key: "xMin" | "xMax" | "yMin" | "yMax" | "maxRuns") => (
    <label>
      {label}
      <Input
        type="number"
        numberStyle="plain"
        step={key === "maxRuns" ? 1 : "any"}
        value={(key === "xMin" || key === "xMax") && !showXOverride ? "" : (draft[key] ?? "")}
        placeholder={key === "maxRuns" || settings[key] === undefined ? undefined : String(settings[key])}
        onChange={(event) => {
          const value = event.target.value === "" ? undefined : event.target.valueAsNumber;
          if (key !== "xMin" && key !== "xMax") return update(key, value);
          setError("");
          setDraft((current) => ({
            ...current,
            ...(!showXOverride && { xMin: undefined, xMax: undefined }),
            xRangeAxis,
            [key]: value,
          }));
        }}
      />
    </label>
  );
  function apply() {
    try {
      if (draft.expression?.trim()) parseExpression(draft.expression);
      if (draft.axis === "field" && !draft.axisField) throw new Error("请选择横轴指标");
      if (
        draft.maxRuns !== undefined &&
        (!Number.isInteger(draft.maxRuns) || draft.maxRuns < 1 || draft.maxRuns > 30)
      ) {
        throw new Error("最大运行数须为 1 至 30");
      }
      for (const range of [
        { min: draft.xMin, max: draft.xMax },
        { min: draft.yMin, max: draft.yMax },
      ] satisfies AxisRange[]) {
        if (!validAxisRange(range)) throw new Error("最小值须小于最大值");
      }
      if (
        settings.logarithmic &&
        [draft.yMin, draft.yMax].some((value) => value !== undefined && value <= 0)
      ) {
        throw new Error("对数纵轴范围必须大于零");
      }
      if ((draft.metrics?.length ?? 0) > 12) throw new Error("最多选择 12 项指标");
      const boundAxis = draft.xMin === undefined && draft.xMax === undefined ? undefined : savedRangeAxis;
      onApply({
        ...edited,
        options: { ...draft, xRangeAxis: boundAxis, expression: draft.expression?.trim() || undefined },
      });
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  const tabs = [
    {
      value: "数据",
      label: "数据",
      content: (
        <div className="mc-panel-form">
          <label>
            图表标题
            <Input
              value={draft.title ?? ""}
              placeholder={panel.metric}
              maxLength={160}
              onChange={(event) => update("title", event.target.value)}
            />
          </label>
          <fieldset className="settings-axis">
            <legend>横轴</legend>
            <AxisPicker
              axis={draft.axis}
              field={draft.axisField}
              metrics={axisMetrics}
              label="横轴数据"
              inherited={defaults}
              onChange={(axis, axisField) => {
                setError("");
                setDraft((current) => ({
                  ...current,
                  axis,
                  axisField,
                  xRangeAxis: savedRangeAxis,
                }));
              }}
            />
            {(draft.axis !== "field" || draft.axisField) && (
              <div className="field-pair">
                {numberField("横轴最小值", "xMin")}
                {numberField("横轴最大值", "xMax")}
              </div>
            )}
            <label>
              横轴标签
              <Input
                value={draft.xLabel ?? ""}
                maxLength={80}
                onChange={(event) => update("xLabel", event.target.value)}
              />
            </label>
          </fieldset>
          <fieldset className="settings-axis">
            <legend>纵轴</legend>
            <MetricPicker
              values={draft.metrics?.length ? draft.metrics : [panel.metric]}
              metrics={[
                ...new Set([
                  panel.metric,
                  ...(draft.metrics ?? []),
                  ...metrics,
                ]),
              ]}
              onChange={(selected) => update("metrics", selected)}
            />
            <div className="field-pair">
              {numberField("纵轴最小值", "yMin")}
              {numberField("纵轴最大值", "yMax")}
            </div>
            <label>
              纵轴标签
              <Input
                value={draft.yLabel ?? ""}
                maxLength={80}
                onChange={(event) => update("yLabel", event.target.value)}
              />
            </label>
          </fieldset>
          {numberField("最大运行数", "maxRuns")}
        </div>
      ),
    },
    {
      value: "分组",
      label: "分组",
      content: (
        <div className="mc-panel-form">
          <label>
            按运行配置分组
            <Select
              label="按运行配置分组"
              value={draft.groupBy ?? "none"}
              onValueChange={(value) =>
                update("groupBy", value as ChartSettings["groupBy"])
              }
              options={[
                { value: "none", label: "逐运行" },
                { value: "project", label: "项目" },
                { value: "model_name", label: "模型" },
                { value: "precision", label: "精度" },
                { value: "strategy", label: "训练策略" },
              ]}
            />
          </label>
          {draft.groupBy && draft.groupBy !== "none" && (
            <p>按相同横坐标计算各组均值。缺少配置的运行归入「未记录」。</p>
          )}
        </div>
      ),
    },
    {
      value: "显示",
      label: "显示",
      content: (
        <div className="mc-panel-form">
          <SmoothingFields
            value={draft.smoothing === undefined ? undefined : settings}
            inherited={defaults}
            onChange={(next) => {
              setError("");
              setDraft((current) => ({
                ...current,
                smoothing: next?.smoothing,
                smoothingMethod: next?.smoothingMethod,
              }));
            }}
          />
          {settings.smoothing > 0 && (
            <label className="inline-field">
              <Checkbox
                checked={settings.raw}
                onChange={(event) => update("raw", event.target.checked)}
              />
              同时显示原始曲线
            </label>
          )}
          <label>
            图例位置
            <Select
              label="图例位置"
              value={draft.legend ?? "top"}
              onValueChange={(value) =>
                update("legend", value as ChartSettings["legend"])
              }
              options={[
                { value: "top", label: "上方" },
                { value: "bottom", label: "下方" },
                { value: "left", label: "左侧" },
                { value: "right", label: "右侧" },
                { value: "none", label: "隐藏" },
              ]}
            />
          </label>
          <label>
            坐标文字
            <Select
              label="坐标文字"
              value={String(draft.fontSize ?? 10)}
              onValueChange={(value) =>
                update("fontSize", Number(value) as ChartSettings["fontSize"])
              }
              options={[
                { value: "10", label: "小" },
                { value: "12", label: "中" },
                { value: "14", label: "大" },
              ]}
            />
          </label>
          <label className="inline-field">
            <Checkbox
              checked={settings.logarithmic}
              onChange={(event) => update("logarithmic", event.target.checked)}
            />
            纵轴使用对数
          </label>
        </div>
      ),
    },
    {
      value: "表达式",
      label: "表达式",
      content: (
        <div className="mc-panel-form">
          <label>
            计算表达式
            <textarea
              className="mi-input"
              rows={4}
              maxLength={400}
              value={draft.expression ?? ""}
              placeholder={'metric("train_loss_step") * 100'}
              onChange={(event) => update("expression", event.target.value)}
            />
          </label>
          <p>
            使用数字、metric("指标名")、括号和四则运算。清空后显示纵轴所选指标。
          </p>
        </div>
      ),
    },
  ];
  return (
    <Dialog
      title="面板设置"
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="xl"
      footer={
        <>
          <div className="mc-panel-feedback">
            {error && <p role="alert">{error}</p>}
          </div>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={apply}>
            应用
          </Button>
        </>
      }
    >
      <DialogSplit
        primaryLabel="图表预览"
        secondaryLabel="面板参数"
        ratio="1:1"
        primary={
          <div className="mc-panel-preview">
            <MetricChart
              panel={edited}
              metric={metric}
              settings={settings}
              loading={loading}
              fullscreen
            />
            {readError && <p role="status">{readError}</p>}
          </div>
        }
        secondary={
          <div className="mc-panel-tabs">
            <Tabs label="设置分类" items={tabs} />
          </div>
        }
      />
    </Dialog>
  );
}

export function CurveAnalysis({
  panel,
  runs,
  raw,
  onClose,
}: {
  panel: VisualPanel;
  runs: Run[];
  raw: RawSeries[];
  onClose: () => void;
}) {
  const rows = raw
    .filter((series) => series.points.length)
    .map((series) => {
      const { points } = series;
      const first = points[0].value;
      const last = points.at(-1)!.value;
      const range = points.reduce(
        ([min, max], item) => [Math.min(min, item.value), Math.max(max, item.value)],
        [first, first],
      );
      return { ...series, first, last, range };
    });
  const runsById = new Map(runs.map((run) => [run.id, run.name]));
  const number = (value: number) => value.toPrecision(5);
  const differences = rows.flatMap((row, i) => {
    const prior = rows.slice(0, i).find((item) => item.metric === row.metric);
    if (!prior) return [];
    const earlier = new Map(prior.points.map((point) => [point.step, point.value]));
    const pair = [...row.points].reverse().find((point) => earlier.has(point.step));
    return pair
      ? [
          {
            key: row.run_id + row.metric,
            label: `${runsById.get(row.run_id)} 与 ${runsById.get(prior.run_id)} · ${row.metric} · Step ${pair.step}`,
            difference: pair.value - earlier.get(pair.step)!,
          },
        ]
      : [];
  });
  return (
    <Modal title={"分析曲线 · " + panelTitle(panel)} onClose={onClose}>
      <div className="dialog-body">
        {!rows.length && <p>当前还没有可分析的原始数据。</p>}
        {rows.map((row) => (
          <div className="analysis-row" key={JSON.stringify([row.run_id, row.metric])}>
            <strong>
              {runsById.get(row.run_id)} · {row.metric}
            </strong>
            <p>
              {row.points.length} 点 ｜ 首值 {number(row.first)} ｜ 末值 {number(row.last)} ｜ 变化{" "}
              {number(row.last - row.first)}
            </p>
            <p>
              最小 {number(row.range[0])} ｜ 最大 {number(row.range[1])}
            </p>
          </div>
        ))}
        {differences.map((row) => (
          <p key={row.key}>
            {row.label}，差值 {number(row.difference)}
          </p>
        ))}
      </div>
    </Modal>
  );
}
