type Kind = "panel" | "section";
type Position = { element: HTMLElement; rect: DOMRect };
export type Destination = { element: HTMLElement; after: boolean };
const animations = new WeakMap<HTMLElement, Animation>();

function measure(container: Element, kind: Kind) {
  const attr = kind === "section" ? "data-section-id" : "data-panel-card";
  const items = Array.from(container.querySelectorAll<HTMLElement>(`[${attr}]`)).filter(
    (el) => el.closest(`[data-${kind}-scope]`) === container,
  );
  return new Map(
    items.map((element) => [element.getAttribute(attr)!, { element, rect: element.getBoundingClientRect() }]),
  );
}

// Sample in-flight positions before interrupting a slide, then animate from there to the new layout.
function transition(container: Element, kind: Kind) {
  const before = measure(container, kind);
  for (const { element } of before.values()) animations.get(element)?.cancel();
  return () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [id, { element, rect }] of measure(container, kind)) {
      const from = before.get(id)?.rect;
      if (!from || !rect.width || !rect.height || element.hasAttribute("data-mc-lifted")) continue;
      const x = from.left - rect.left;
      const y = from.top - rect.top;
      const sx = from.width / rect.width;
      const sy = from.height / rect.height;
      if (!x && !y && sx === 1 && sy === 1) continue;
      const animation = element.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`, transformOrigin: "top left" },
          { transform: "none", transformOrigin: "top left" },
        ],
        { duration: 210, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
      animations.set(element, animation);
    }
  };
}

function nearest(positions: Position[], x: number, y: number) {
  let best: Position | undefined;
  let distance = Infinity;
  for (const position of positions) {
    const d = Math.hypot(position.rect.left - x, position.rect.top - y);
    if (d < distance) {
      best = position;
      distance = d;
    }
  }
  return best;
}

// React keeps ownership of every chart. Move just an invisible space through the live grid.
export function createPreview(
  container: Element,
  kind: Kind,
  item: HTMLElement,
  startX: number,
  startY: number,
) {
  const positions = Array.from(measure(container, kind).values());
  const origin = item.getBoundingClientRect();
  const bounds = container.getBoundingClientRect();
  const siblings = positions.filter(
    ({ element }) => kind === "section" || element.parentElement === item.parentElement,
  );
  const sections = Array.from(container.querySelectorAll<HTMLElement>("[data-section-id]"), (element) => ({
    element,
    rect: element.getBoundingClientRect(),
  }));
  // A one-column grid can lose an entire row. Keep the next heading under the pointer.
  const source = kind === "panel" ? sections.find(({ element }) => element.contains(item)) : undefined;
  const minHeight = source?.element.style.minHeight;
  if (source) source.element.style.minHeight = source.rect.height + "px";
  const space = document.createElement("div");
  space.setAttribute("aria-hidden", "true");
  space.style.height = origin.height + "px";
  space.style.margin = getComputedStyle(item).margin;
  item.before(space);
  let current: Destination | undefined;

  // Resolve against the starting geometry, not the moving neighbors. Adjust for scrolling.
  function locate(clientX: number, clientY: number): Destination | undefined {
    const now = container.getBoundingClientRect();
    const x = clientX + bounds.left - now.left;
    const y = clientY + bounds.top - now.top;
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return;

    if (kind === "panel") {
      const section = sections.find(({ rect }) => y >= rect.top && y <= rect.bottom);
      if (!section) return;
      if (!section.element.contains(item)) {
        const cards = positions.filter(({ element }) => section.element.contains(element));
        if (!cards.length || y < cards[0].rect.top) return { element: section.element, after: true };
        const card = nearest(cards, x - cards[0].rect.width / 2, y - cards[0].rect.height / 2)!;
        const horizontal = Number(card.element.parentElement?.dataset.panelColumns) > 1;
        const after = horizontal
          ? x >= card.rect.left + card.rect.width / 2
          : y >= card.rect.top + card.rect.height / 2;
        return { element: card.element, after };
      }
    }
    const neighbor = nearest(siblings, origin.left + x - startX, origin.top + y - startY);
    if (!neighbor || neighbor.element === item) return;
    const after = !!(item.compareDocumentPosition(neighbor.element) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { element: neighbor.element, after };
  }

  function place(next?: Destination) {
    if (next?.element === current?.element && next?.after === current?.after) return;
    current = next;
    const animate = transition(container, kind);
    if (!next) item.before(space);
    else if (kind === "panel" && next.element.hasAttribute("data-section-id")) {
      const grid = next.element.querySelector("[data-panel-columns]");
      if (grid) grid.append(space);
      else space.remove();
    } else {
      const anchor =
        kind === "section" ? (next.element.closest(".section-page-layout") ?? next.element) : next.element;
      if (next.after) anchor.after(space);
      else anchor.before(space);
    }
    animate();
  }

  return {
    origin,
    locate,
    place,
    finish() {
      const animate = transition(container, kind);
      space.remove();
      if (source) source.element.style.minHeight = minHeight ?? "";
      return animate;
    },
  };
}
