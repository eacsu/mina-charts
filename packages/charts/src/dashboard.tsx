import { useState, useMemo, useId, type ReactNode } from "react";
import { Button, IconButton, Popover } from "@eacsu/mina-ui";
import { VisualIcon } from "./charts/icon.js";
import { DataContext, type DashboardData } from "./panel-data.js";
import { ChartCard, type PanelAction } from "./charts/card.js";
import { PanelHeading } from "./charts/heading.js";
import { panelTitle, defaultSettings, type ChartDefaults, type VisualPanel } from "./charts/model.js";
import type { Run, RawSeries } from "./charts/data.js";
import { ChartDefaultsDialog, SettingsDialog, CurveAnalysis, Modal } from "./dialogs.js";
import { panelSearch } from "./search.js";
import { usePanelReorder, movePanel, orderPanels, type PanelOrder } from "./panel-reorder.js";
import { useSectionDrag, moveSection } from "./section-reorder.js";
import { SectionPage } from "./section-page.js";
import { SectionHeading } from "./section-heading.js";
export { ChartCard as ChartPanel, type PanelAction } from "./charts/card.js";
export { PanelHeading, type PanelGrip } from "./charts/heading.js";
export { SectionPage } from "./section-page.js";
export { usePanelReorder, movePanel, orderPanels, orderedPanelIds, type PanelOrder } from "./panel-reorder.js";
export {
  ChartDefaultsDialog,
  SettingsDialog as ChartSettings,
  CurveAnalysis as ChartAnalysis,
} from "./dialogs.js";
export { SectionHeading as DashboardSection } from "./section-heading.js";
export { DataContext as ChartDataContext, type DashboardData } from "./panel-data.js";
export type Section = {
  id: string;
  title: string;
  pinned?: boolean;
  collapsed?: boolean;
  columns?: number;
  sort?: boolean;
};
export type DashboardLayout = {
  sections: Section[];
  panels: VisualPanel[];
  order?: PanelOrder;
  defaults?: ChartDefaults;
};
export interface DashboardProps extends DashboardData {
  initial: DashboardLayout;
  runs: Run[];
  metrics: string[];
  onChange?: (layout: DashboardLayout) => void;
  onAction?: (action: PanelAction, panel: VisualPanel, data: RawSeries[]) => void;
  renderPanel?: (panel: VisualPanel, fullscreen: boolean) => ReactNode;
}
type Dialog = { action: PanelAction; panel: VisualPanel; data: RawSeries[] };
export function Dashboard({
  initial,
  runs,
  metrics,
  onChange,
  onAction,
  renderPanel,
  ...data
}: DashboardProps) {
  const uid = useId();
  const [history, setHistory] = useState<{
    past: DashboardLayout[];
    current: DashboardLayout;
    future: DashboardLayout[];
  }>({ past: [], current: initial, future: [] });
  const { past, current, future } = history;
  const { sections, panels, order = {}, defaults = defaultSettings } = current;
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Dialog>();
  const [section, setSection] = useState<Section>();
  const [sectionMenu, setSectionMenu] = useState<string>();
  const [insertAt, setInsertAt] = useState<number>();
  const [editDefaults, setEditDefaults] = useState(false);
  const [full, setFull] = useState<string>();
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState<string[]>([]);
  const shown = useMemo(() => runs.filter((run) => !hidden.includes(run.id)), [runs, hidden]);
  const filter = panelSearch(search);
  function update(next: typeof history) {
    setHistory(next);
    onChange?.(next.current);
  }
  function edit(patch: Partial<DashboardLayout>) {
    update({ past: [...past.slice(-49), current], current: { ...current, ...patch }, future: [] });
    setDialog(undefined);
  }
  function modify(value: Section) {
    edit({ sections: sections.map((s) => (s.id === value.id ? value : s)) });
  }
  const sorted = sections.slice().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  function cardsFor(s: Section) {
    let cards = orderPanels(
      panels.filter((p) => p.group === s.id),
      order[s.id],
    );
    if (s.sort) cards.sort((a, b) => panelTitle(a).localeCompare(panelTitle(b)));
    return cards;
  }
  const groups = sorted.map((s) => {
    return { section: s, cards: cardsFor(s).filter(filter.match) };
  });
  const all = groups.flatMap((g) => g.cards);
  const focus = all.find((p) => p.id === full);
  const ids = (id: string) => panels.filter((p) => p.group === id).map((p) => p.id);
  const drag = usePanelReorder((id, target) => {
    const panel = panels.find((p) => p.id === id);
    if (!panel) return;
    const destination = sections.find((s) => s.id === target.group);
    if (!destination) return;
    const manualOrder = destination.sort
      ? { ...order, [target.group]: cardsFor(destination).map((card) => card.id) }
      : order;
    edit({
      order: movePanel(manualOrder, panel, target, ids(panel.group), ids(target.group)),
      panels:
        panel.group === target.group
          ? panels
          : panels.map((p) => (p === panel ? { ...panel, group: target.group } : p)),
      sections: sections.map((s) => (s.id === target.group ? { ...s, sort: false } : s)),
    });
  });
  const sectionIds = sorted.map((s) => s.id);
  const sort = useSectionDrag(
    sectionIds,
    (from, to) =>
      edit({ sections: moveSection(sectionIds, from, to).map((id) => sections.find((s) => s.id === id)!) }),
    (from, to) =>
      !!sections.find((s) => s.id === from)?.pinned === !!sections.find((s) => s.id === to)?.pinned,
  );
  function action(action: PanelAction, panel: VisualPanel, data: RawSeries[]) {
    switch (action) {
      case "remove":
        setFull(undefined);
        edit({ panels: panels.filter((p) => p.id !== panel.id) });
        break;
      case "copy":
        edit({
          panels: [
            ...panels,
            { ...panel, id: nextId(), options: { ...panel.options, title: panelTitle(panel) + " 副本" } },
          ],
        });
        break;
      case "fullscreen":
        setFull(panel.id);
        break;
      case "settings":
      case "analysis":
      case "move":
        setDialog({ action, panel, data });
        break;
      default:
        onAction?.(action, panel, data);
    }
  }
  function card(panel: VisualPanel, fullscreen: boolean, neighbors: string[]) {
    const grip = fullscreen ? undefined : drag.grip(panel.id, panel.group, neighbors);
    const custom = renderPanel?.(panel, fullscreen);
    if (custom != null)
      return (
        <article className="chart-shell" data-panel-card={panel.id} key={panel.id}>
          <PanelHeading
            title={panelTitle(panel)}
            grip={grip}
            actions={
              <>
                {!fullscreen && <button onClick={() => setFull(panel.id)}>全屏</button>}
                <button onClick={() => action("move", panel, [])}>移动</button>
                <button onClick={() => action("copy", panel, [])}>复制</button>
                <button onClick={() => action("remove", panel, [])}>移除</button>
              </>
            }
          />
          {custom}
        </article>
      );
    return (
      <ChartCard
        key={panel.id}
        panel={panel}
        runs={shown}
        defaults={defaults}
        onError={setError}
        onAction={action}
        external={!!onAction}
        syncGroup={uid}
        fullscreen={fullscreen}
        grip={grip}
      />
    );
  }
  function newSection(near?: Section, after = false) {
    setInsertAt(near ? sections.indexOf(near) + Number(after) : sections.length);
    setSection({ id: nextId(), title: "新分区", pinned: near?.pinned });
  }
  function nextId() {
    return uid + Date.now().toString(36);
  }
  function close() {
    setDialog(undefined);
  }
  const toggles = (
    <div className="mc-controls">
      {runs.map((run) => (
        <label key={run.id}>
          <input
            type="checkbox"
            checked={!hidden.includes(run.id)}
            onChange={() =>
              setHidden(hidden.includes(run.id) ? hidden.filter((id) => id !== run.id) : [...hidden, run.id])
            }
          />
          {run.name}
        </label>
      ))}
    </div>
  );
  return (
    <DataContext.Provider value={data}>
      <div className="mc-board">
        <div className="mc-controls">
          <input
            aria-label="搜索面板"
            type="search"
            placeholder="搜索面板，支持 /正则/"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button onClick={() => setEditDefaults(true)}>全局设置</button>
          <button onClick={() => newSection()}>新增分区</button>
          <button
            disabled={!past.length}
            onClick={() =>
              update({ past: past.slice(0, -1), current: past.at(-1)!, future: [current, ...future] })
            }
          >
            撤销
          </button>
          <button
            disabled={!future.length}
            onClick={() => update({ past: [...past, current], current: future[0], future: future.slice(1) })}
          >
            重做
          </button>
        </div>
        {toggles}
        {(error || filter.error) && <p role="alert">{filter.error || error}</p>}
        <div data-section-scope="" {...sort.scope}>
          <div data-panel-scope="" {...drag.scope}>
            {groups.map(({ section: s, cards }) =>
              search && !cards.length ? null : (
                <SectionPage
                  key={s.id}
                  title={s.title}
                  panels={cards}
                  query={search}
                  maxColumns={s.columns}
                  expanded={!s.collapsed}
                >
                  {(page, controls, columns) => (
                    <section data-section-id={s.id}>
                      <SectionHeading
                        title={s.title}
                        count={cards.length}
                        expanded={!s.collapsed}
                        grip={sort.grip(s.id)}
                        controls={controls}
                        onToggle={() => modify({ ...s, collapsed: !s.collapsed })}
                      >
                        <div className="section-actions">
                          <IconButton
                            label={`置顶 ${s.title}`}
                            title={s.pinned ? "取消置顶" : "置顶分区"}
                            aria-pressed={!!s.pinned}
                            onClick={() => modify({ ...s, pinned: !s.pinned })}
                          >
                            <VisualIcon name="pin" />
                          </IconButton>
                          <IconButton
                            label={`分区设置 ${s.title}`}
                            title="分区设置"
                            onClick={() => setSection(s)}
                          >
                            <VisualIcon name="settings" />
                          </IconButton>
                          <Popover
                            label={`分区操作 ${s.title}`}
                            align="end"
                            open={sectionMenu === s.id}
                            onOpenChange={(open) => setSectionMenu(open ? s.id : undefined)}
                            trigger={
                              <IconButton label={`分区操作 ${s.title}`} title="更多操作">
                                <VisualIcon name="more" />
                              </IconButton>
                            }
                          >
                            <div className="panel-menu" onClick={() => setSectionMenu(undefined)}>
                              <Button
                                variant="ghost"
                                disabled={!metrics.length}
                                onClick={() =>
                                  setDialog({
                                    action: "settings",
                                    panel: {
                                      id: nextId(),
                                      metric: metrics[0],
                                      group: s.id,
                                      options: {},
                                    },
                                    data: [],
                                  })
                                }
                              >
                                添加面板
                              </Button>
                              <Button variant="ghost" onClick={() => setSection(s)}>
                                重命名分区
                              </Button>
                              <Button variant="ghost" onClick={() => modify({ ...s, sort: !s.sort })}>
                                {s.sort ? "取消名称排序" : "按名称排序面板"}
                              </Button>
                              <Button variant="ghost" onClick={() => newSection(s)}>
                                在上方新增分区
                              </Button>
                              <Button variant="ghost" onClick={() => newSection(s, true)}>
                                在下方新增分区
                              </Button>
                              <Button
                                variant="ghost"
                                disabled={!!ids(s.id).length}
                                onClick={() => setSection(s)}
                              >
                                删除空分区
                              </Button>
                            </div>
                          </Popover>
                        </div>
                      </SectionHeading>
                      {!s.collapsed && (
                        <div
                          data-panel-columns={columns}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
                            gap: 14,
                          }}
                        >
                          {page.map((p) =>
                            card(
                              p,
                              false,
                              cards.map((p) => p.id),
                            ),
                          )}
                        </div>
                      )}
                    </section>
                  )}
                </SectionPage>
              ),
            )}
          </div>
        </div>
        {focus && (
          <Modal
            fullscreen
            title={panelTitle(focus)}
            onClose={() => setFull(undefined)}
          >
            <div className="mc-controls">
              {[-1, 1].map((dir) => (
                <button
                  key={dir}
                  disabled={!all[all.indexOf(focus) + dir]}
                  onClick={() => setFull(all[all.indexOf(focus) + dir].id)}
                >
                  {dir < 0 ? "上一面板" : "下一面板"}
                </button>
              ))}
            </div>
            {toggles}
            {card(focus, true, [])}
          </Modal>
        )}
        {section && (
          <Modal title="分区设置" onClose={() => setSection(undefined)}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!section.title.trim()) return;
                if (sections.some((s) => s.id === section.id)) modify(section);
                else {
                  const next = sections.slice();
                  next.splice(insertAt ?? next.length, 0, section);
                  edit({ sections: next });
                }
                setSection(undefined);
              }}
            >
              <label>
                分区名称
                <input
                  required
                  value={section.title}
                  onChange={(e) => setSection({ ...section, title: e.target.value })}
                />
              </label>
              <label>
                列数
                <select
                  value={section.columns ?? 3}
                  onChange={(e) => setSection({ ...section, columns: Number(e.target.value) })}
                >
                  {[1, 2, 3].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!section.sort}
                  onChange={(e) => setSection({ ...section, sort: e.target.checked })}
                />
                按名称排序
              </label>
              <button
                type="button"
                disabled={!!ids(section.id).length || !sectionIds.includes(section.id)}
                onClick={() => {
                  edit({ sections: sections.filter((s) => s.id !== section.id) });
                  setSection(undefined);
                }}
              >
                删除空分区
              </button>
              <button type="submit">应用</button>
            </form>
          </Modal>
        )}
        {editDefaults && (
          <ChartDefaultsDialog
            defaults={defaults}
            metrics={metrics}
            onApply={(axis, axisField, smoothing, projectRanges) => {
              edit({ defaults: { ...defaults, ...smoothing, axis, axisField, projectRanges } });
              setEditDefaults(false);
            }}
            onClose={() => setEditDefaults(false)}
          />
        )}
        {dialog?.action === "settings" && (
          <SettingsDialog
            panel={dialog.panel}
            metrics={metrics}
            runs={shown}
            defaults={defaults}
            onClose={close}
            onApply={(panel) =>
              edit({
                panels: panels.some((p) => p.id === panel.id)
                  ? panels.map((p) => (p.id === panel.id ? panel : p))
                  : [...panels, panel],
              })
            }
          />
        )}
        {dialog?.action === "analysis" && (
          <CurveAnalysis panel={dialog.panel} runs={shown} raw={dialog.data} onClose={close} />
        )}
        {dialog?.action === "move" && (
          <Modal title="移动面板" onClose={close}>
            {sections.map((s) => (
              <button
                key={s.id}
                disabled={s.id === dialog.panel.group}
                onClick={() =>
                  edit({ panels: panels.map((p) => (p.id === dialog.panel.id ? { ...p, group: s.id } : p)) })
                }
              >
                {s.title}
              </button>
            ))}
          </Modal>
        )}
      </div>
    </DataContext.Provider>
  );
}

export { useSectionReorder, moveSection } from "./section-reorder.js";
export function SortableSections({
  sections,
  onChange,
  children,
}: {
  sections: (Section & { count?: number })[];
  onChange: (sections: Section[]) => void;
  children: (section: Section) => ReactNode;
}) {
  const items = sections.slice().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  const ids = items.map((s) => s.id);
  const reorder = useSectionDrag(
    ids,
    (from, to) => onChange(moveSection(ids, from, to).map((id) => items[ids.indexOf(id)])),
    (from, to) => !!items[ids.indexOf(from)]?.pinned === !!items[ids.indexOf(to)]?.pinned,
  );
  return (
    <div className="mc-board" data-section-scope="" {...reorder.scope}>
      {items.map((s) => (
        <section key={s.id} data-section-id={s.id}>
          <SectionHeading
            title={s.title}
            count={s.count ?? 1}
            controls={null}
            expanded={!s.collapsed}
            grip={reorder.grip(s.id)}
            onToggle={() =>
              onChange(items.map((item) => (item === s ? { ...s, collapsed: !s.collapsed } : item)))
            }
          />
          {!s.collapsed && children(s)}
        </section>
      ))}
    </div>
  );
}
