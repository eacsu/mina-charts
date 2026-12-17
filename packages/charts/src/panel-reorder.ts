import { useReorderDrag } from "./reorder-drag.js";
import type { PanelGrip } from "./charts/heading.js";
import type { VisualPanel } from "./charts/model.js";

export type PanelOrder = Record<string, string[]>;
type Target = { group: string; id?: string; after?: boolean };

export function orderedPanelIds(ids: string[], saved: string[] = []) {
  return [...new Set([...(Array.isArray(saved) ? saved : []), ...ids])];
}

export function orderPanels<T extends VisualPanel>(panels: T[], saved?: string[]) {
  if (!Array.isArray(saved) || !saved.length) return panels;
  const byId = new Map(panels.map((panel) => [panel.id, panel]));
  return orderedPanelIds([...byId.keys()], saved).flatMap((id) => {
    const panel = byId.get(id);
    return panel ? [panel] : [];
  });
}

export function movePanel(
  order: PanelOrder,
  panel: VisualPanel,
  target: Target,
  sourceIds: string[],
  destinationIds: string[],
) {
  const source = orderedPanelIds(sourceIds, order[panel.group]).filter((id) => id !== panel.id);
  const destination =
    target.group === panel.group
      ? source
      : orderedPanelIds(destinationIds, order[target.group]).filter((id) => id !== panel.id);
  const index = target.id ? destination.indexOf(target.id) : -1;
  destination.splice(index < 0 ? destination.length : index + Number(!!target.after), 0, panel.id);
  return { ...order, [panel.group]: source, [target.group]: destination };
}

export function usePanelReorder(onMove: (id: string, target: Target) => void) {
  const { start, scope } = useReorderDrag<Target>(
    "panel",
    (_, { element, after }) => {
      const group = element.closest<HTMLElement>("[data-section-id]")?.dataset.sectionId;
      if (group === undefined) return;
      const id = element.dataset.panelCard;
      return id === undefined ? { group } : { group, id, after };
    },
    (a, b) => a.group === b.group && a.id === b.id && a.after === b.after,
    onMove,
  );

  function grip(id: string, group: string, shown: string[]): PanelGrip {
    return {
      onPointerDown: (event) => start(event, id),
      onKeyDown(event) {
        const offset = ["ArrowLeft", "ArrowUp"].includes(event.key)
          ? -1
          : ["ArrowRight", "ArrowDown"].includes(event.key)
            ? 1
            : 0;
        if (!offset) return;
        event.preventDefault();
        const neighbor = shown[shown.indexOf(id) + offset];
        if (neighbor !== undefined) onMove(id, { group, id: neighbor, after: offset > 0 });
      },
    };
  }

  return { grip, scope };
}
