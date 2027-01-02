import { createMemo, createSignal, onKey } from "@lantharos/adler";
import { colors, dialogOpen, t, textFocused } from "@lantharos/kontur";
import {
  BUILT_IN_ELEMENTS,
  edgeNear,
  edgeOf,
  islandOf,
  isVerticalEdge,
  joinElement,
  moveBar,
  moveIsland,
  rearranged,
  sameArrangement,
  splitElement,
  spotNear,
  spotTargets,
  stepElement,
  stepIsland,
  type Box,
  type Direction,
  type Drop,
  type Edge,
  type Layout,
  type Screen,
} from "@luft/taskbar";
import { extensions } from "../../shared/extensions";
import type { Scene } from "./scene";

export interface Editor {
  select: (edge: Edge) => void;
  save: (layout: Layout) => void;
}

interface Grip extends Box {
  edge: Edge;
  element?: string;
  group?: boolean;
}

const directions: Record<string, Direction> = { Left: [-1, 0], Right: [1, 0], Up: [0, -1], Down: [0, 1] };
const label = (element: string) =>
  BUILT_IN_ELEMENTS.includes(element)
    ? t("settings-taskbar-element-" + element)
    : extensions()!.find(({ id }) => element.startsWith(id + "/"))!.name;
const center = (box: Box, vertical: boolean) => (vertical ? box.y + box.height / 2 : box.x + box.width / 2);
const matches = (box: Box, x: number, y: number, pad: number) =>
  x >= box.x - pad && y >= box.y - pad && x < box.x + box.width + pad && y < box.y + box.height + pad;

export function Targets({
  editor,
  current,
  screen,
  drawn,
  preview,
}: {
  editor: Editor;
  current: () => Layout;
  screen: () => Screen;
  drawn: () => Scene;
  preview: (draft: Layout | null) => void;
}) {
  const targets = createMemo(() => spotTargets(22, 5, 42, screen()));
  const [focus, highlight] = createSignal<string | undefined>(undefined);
  const [dragging, drag] = createSignal<"bar" | "part" | null>(null);
  const keyOf = (grip: Grip) => (grip.element ? (grip.group ? "group:" : "part:") + grip.element : grip.edge);
  const grips = createMemo<Grip[]>(() => [
    ...drawn().bands,
    ...drawn().islands.flatMap(({ edge, handle, parts }) => [
      ...(handle ? [{ ...handle, edge, element: parts[0]!.element, group: true }] : []),
      ...parts.map((part) => ({ ...part, edge })),
    ]),
  ]);
  let pending: Layout | undefined;
  let lastEdge: Edge;
  let pressed = false;
  function aim(grip: Grip, x: number, y: number) {
    const { edge, element, group } = grip;
    const layout = current();
    const reach = Math.min(screen().height, screen().width) * 0.3;
    if (!element) {
      const to = edgeNear(screen(), x, y, reach);
      return to && to !== edge ? moveBar(layout, edge, to) : undefined;
    }
    const { arrangement } = layout;
    const others = drawn()
      .islands.filter((island) => !group || !island.parts.some((part) => part.element === element))
      .map((island) => ({ ...island, parts: island.parts.filter((part) => part.element !== element) }))
      .filter((island) => island.parts.length);
    const hit = others.find((island) => matches(island, x, y, 2));
    const near = hit ?? others.find((island) => matches(island, x, y, 14));
    const spot = near?.spot ?? spotNear(targets(), x, y, reach);
    if (!spot) return;
    const vertical = isVerticalEdge(edgeOf(spot));
    const at = vertical ? y : x;
    const row = others.filter((island) => island.spot === spot);
    const next = row.find((island) => center(island, vertical) > at);
    const neighbour = near ?? next ?? row.at(-1);
    const drop: Drop = neighbour
      ? { beside: neighbour.parts[0]!.element, after: at >= center(neighbour, vertical) }
      : { spot };
    if (group) return rearranged(layout, moveIsland(arrangement, element, drop), edge);
    if (!neighbour || (!hit && layout.bars[neighbour.edge].shape === "separate"))
      return rearranged(layout, splitElement(arrangement, element, drop), edge);
    const before = neighbour.parts.find((part) => center(part, vertical) > at);
    const other = before ?? neighbour.parts.at(-1)!;
    return rearranged(layout, joinElement(arrangement, element, other.element, !before), edge);
  }
  function cancel() {
    pressed = false;
    pending = undefined;
    preview(null);
    drag(null);
  }
  onKey((key) => {
    if (dialogOpen() || textFocused() || key.ctrl || key.alt || key.logo) return;
    if (key.key === "Escape") {
      highlight(undefined);
      cancel();
      return;
    }
    if (dragging()) return;
    const options = grips().filter(({ element }) => element);
    const index = options.findIndex((grip) => keyOf(grip) === focus());
    if (key.key === "Tab" || key.key === "ISO_Left_Tab") {
      const backwards = key.shift || key.key === "ISO_Left_Tab";
      const next = options[backwards ? (index < 0 ? options.length - 1 : index - 1) : index + 1];
      highlight(next && keyOf(next));
      if (next) editor.select(next.edge);
      return !!next;
    }
    const grip = options[index];
    const direction = directions[key.key];
    if (!direction || !grip?.element) return;
    const layout = current();
    const moved = grip.group
      ? stepIsland(layout.arrangement, grip.element, direction, targets())
      : stepElement(layout.arrangement, grip.element, direction, {
          targets: targets(),
          rightToLeft: false,
          separate: (edge) => layout.bars[edge].shape === "separate",
        });
    editor.save(rearranged(layout, moved, grip.edge));
    editor.select(edgeOf(islandOf(moved, grip.element)!.spot));
  });
  return (
    <>
      {() =>
        dragging() === "part" &&
        targets().map(({ x, y, width, height }) => (
          <view
            class="absolute size-2 rounded-full"
            style={{
              x: x + width / 2 - 4,
              y: y + height / 2 - 4,
              background: colors.accent,
              boxShadow: { y: 1, blur: 3, color: "#00000066" },
            }}
          />
        ))
      }
      {() =>
        grips().map((grip) => {
          const { x, y, width, height, edge, element, group } = grip;
          let left = 0,
            top = 0;
          const title = group
            ? t("settings-taskbar-island-move")
            : element
              ? label(element)
              : t("settings-taskbar-bar-" + edge);
          return (
            <view
              class="absolute rounded-small"
              style={() => ({
                x,
                y,
                width,
                height,
                hover: dragging() ? undefined : { background: colors.selected },
                borderWidth: 2,
                borderColor: focus() === keyOf(grip) ? colors.accent : "#00000000",
              })}
              accessibility={{ role: "button", label: title }}
              onClick={() => editor.select(edge)}
              onDrag={{
                start: (px, py) => {
                  pressed = true;
                  highlight(undefined);
                  left = x + px;
                  top = y + py;
                  lastEdge = edge;
                },
                move: (dx, dy) => {
                  if (!pressed || (!dragging() && Math.hypot(dx, dy) < 4)) return;
                  drag(element ? "part" : "bar");
                  const next = aim(grip, left + dx, top + dy);
                  if (next && pending && sameArrangement(next.arrangement, pending.arrangement)) return;
                  pending = next;
                  lastEdge = next
                    ? element
                      ? edgeOf(islandOf(next.arrangement, element)!.spot)
                      : edgeNear(screen(), left + dx, top + dy, Infinity)!
                    : edge;
                  preview(next ?? null);
                },
                end: () => {
                  if (!pressed) return;
                  if (pending) editor.save(pending);
                  editor.select(lastEdge);
                  cancel();
                },
                cancel,
              }}
            />
          );
        })
      }
    </>
  );
}
