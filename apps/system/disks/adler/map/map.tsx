import { createMemo, createSignal, For, textScale, untrack } from "@lantharos/adler";
import {
  Attached,
  attachedGap,
  beside,
  bytes,
  colors,
  createContextMenu,
  createTooltip,
  enter,
  Icon,
  Meter,
  picked,
  t,
  type Placed,
} from "@lantharos/kontur";
import { place } from "../editor/edits.ts";
import { limits, limitsOf, type Limits } from "../editor/limits.ts";
import { draft, layout, setDraft } from "../editor/plan.ts";
import { drive, editing, openSegment, volumeOf } from "../state/drives.ts";
import { Edit } from "./edit.tsx";
import { fit } from "./fit.ts";
import { moved, type Grip } from "./grips.ts";
import { Look } from "./look.tsx";
import { volumeMenu } from "./menus.ts";
import { current, pieces, type Piece } from "./pieces.ts";

const HEIGHT = 184;
const GAP = 4;
const SLIVER = 18;
/** The width a piece needs before its name goes on it. */
export const NAMED = 76;
const FIELDS = 372;
const nowhere: Placed = { left: 0, width: 0 };

/** Moves an end of a partition, or all of it, and adds that to the plan on letting go. */
function dragging(grip: Grip, scale: () => number, over: () => Piece | null | undefined) {
  let held: { part: NonNullable<Piece["part"]>; scale: number; limits: Limits } | null = null;
  return {
    start: () => {
      const part = untrack(editing) ? untrack(over)?.part : null;
      held = part ? { part, limits: limitsOf(untrack(layout)!, part), scale: untrack(scale) } : null;
      if (part) openSegment(part.key);
    },
    move: (x: number) => {
      if (held?.scale) setDraft({ key: held.part.key, ...moved(grip, held.part, held.limits, x / held.scale) });
    },
    end: () => {
      const target = untrack(draft);
      setDraft(null);
      if (target && held) place(held.part, target.offset, target.size);
      held = null;
    },
  };
}

function Stretch({ piece, at, scale }: { piece: () => Piece; at: () => Placed; scale: () => number }) {
  const selected = () => current()?.key === piece().key;
  const free = () => piece().name === null;
  const label = () =>
    t("disks-segment.tooltip", { name: piece().name ?? t("disks-free-space"), size: bytes(piece().size) });
  const named = createMemo(() => at().width >= NAMED);
  const { hover, tooltip } = createTooltip(untrack(label));
  const { onMenu, menu } = createContextMenu(() => {
    const volume = !editing() && volumeOf(piece().key);
    return volume ? volumeMenu(drive()!, volume) : [];
  });
  return (
    <view
      class="absolute top-0 rounded-row"
      style={() => ({
        x: at().left,
        width: at().width,
        height: HEIGHT,
        background: selected() ? picked() : free() ? colors.raised : colors.control,
        hover: selected() ? undefined : { background: free() ? colors.hover : colors.controlHover },
      })}
      accessibility={() => ({ role: "radio", label: label(), checked: selected() })}
      onHover={(over) => hover(over && !untrack(named))}
      onClick={() => openSegment(piece().key)}
      onMenu={(x, y) => {
        hover(false);
        openSegment(untrack(piece).key);
        onMenu(x, y);
      }}
      onDrag={dragging("move", scale, piece)}
    >
      {() =>
        named() && (
          <view class="absolute inset-0 flex-col justify-between px-3.5 pt-3 pb-3.5">
            <view class="flex-col gap-0.5">
              <view class="items-center gap-1.5">
                <view class="min-w-0 text-body font-semibold truncate" style={() => ({ color: free() ? colors.muted : colors.text })}>
                  {() => piece().name ?? t("disks-free-short")}
                </view>
                {() => piece().encrypted && <Icon name="lock" size={13} />}
              </view>
              <view class="text-caption text-muted truncate">{() => bytes(piece().size)}</view>
            </view>
            {() =>
              piece().used !== null && (
                <view class="h-1.5">
                  <Meter label={label()} fraction={() => piece().used ?? 0} />
                </view>
              )
            }
          </view>
        )
      }
      {tooltip}
      {menu}
    </view>
  );
}

function Handle({ x, grip, scale }: { x: () => number; grip: Grip; scale: () => number }) {
  return (
    <view
      class="absolute items-center justify-center"
      style={() => ({ x: x() - 11, width: 22, height: HEIGHT })}
      focusable={false}
      onClick={() => {}}
      onDrag={dragging(grip, scale, current)}
    >
      <view class="w-[7px] h-11 rounded-full bg-accent" />
    </view>
  );
}

/** The drive from end to end. What can be done about the piece that’s picked hangs from it. */
export function DriveMap() {
  const [width, resize] = createSignal(0);
  const fitted = createMemo(() => fit(pieces().map(({ size }) => size), width(), GAP, SLIVER));
  const placeOf = (key: string | undefined) =>
    fitted().placed[pieces().findIndex((piece) => piece.key === key)] ?? nowhere;
  const scale = () => fitted().pixelsPerByte;
  const here = createMemo(() => placeOf(current()?.key));
  const grips = createMemo(() => {
    const within = limits();
    const part = current()?.part;
    if (!editing() || !within || !part) return "";
    const sized = within.smallest < part.size || within.largest > part.size;
    return sized ? (within.movable ? "both" : "end") : "";
  });
  const shown = createMemo(() => `${current()?.key}:${editing()}`);
  const [needed, need] = createSignal(0);
  const controls = createMemo(() => beside(here(), editing() && current()?.part ? FIELDS * textScale() : needed(), width()));
  return (
    <view class="flex-col" onLayout={resize} style={{ minHeight: HEIGHT }}>
      <view class="absolute inset-0" focusGroup accessibility={{ role: "group", label: t("disks-partitions") }}>
        <For each={pieces} by={({ key }) => key}>
          {(piece) => <Stretch piece={piece} at={() => placeOf(piece().key)} scale={scale} />}
        </For>
      </view>
      {() =>
        width() > 0 &&
        current() && (
          <view class="flex-col" style={{ margin: [HEIGHT + attachedGap, 0, 0, 0] }}>
            <Attached piece={here} controls={controls}>
              {() => {
                shown();
                need(0);
                const named = untrack(here).width >= NAMED;
                return (
                  <view class="shrink-0" style={enter(0, 0, 1, 200)}>
                    <view
                      class="shrink-0"
                      style={() => (editing() && current()?.part ? { width: "100%" } : { minWidth: here().width })}
                      onLayout={need}
                    >
                      {untrack(editing) ? <Edit named={named} /> : <Look named={named} />}
                    </view>
                  </view>
                );
              }}
            </Attached>
          </view>
        )
      }
      {() => grips() === "both" && <Handle x={() => here().left} grip="start" scale={scale} />}
      {() => grips() && <Handle x={() => here().left + here().width} grip="end" scale={scale} />}
    </view>
  );
}
