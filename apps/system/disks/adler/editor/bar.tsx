import { createMemo, createSignal, untrack } from "@lantharos/adler";
import { bytes, colors, t } from "@luft/kontur";
import { fit } from "../drive/fit.ts";
import { place } from "./edits.ts";
import type { Limits } from "./limits.ts";
import { alignDown, end, gaps, MiB, type Layout, type Part, type Span } from "./model.ts";
import { base, draft, select, selected, setDraft } from "./plan.ts";

const HEIGHT = 112;
const GAP = 4;
const SLIVER = 16;
const LABELLED = 64;
const tones = [colors.accent, colors.tertiary, colors.secondary];
/** The same colours as on the drive’s page, with the next ones for what’s new. */
const order = createMemo(() => [...(base()?.parts ?? [])].sort((a, b) => b.size - a.size).map(({ key }) => key));
const toneOf = (key: string) => {
  const index = order().indexOf(key);
  return (index < 0 ? order().length + Number(key.split(":")[1]) - 1 : index) % tones.length;
};
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

interface Piece {
  key: string;
  span: Span;
  part: Part | null;
  tone: number;
}

type Grip = "start" | "end" | "move";

function moved(grip: Grip, part: Part, limits: Limits, by: number): Span {
  const delta = Math.round(by / MiB) * MiB;
  const stop = end(part);
  if (grip === "end") {
    const most = Math.min(limits.largest, limits.after - part.offset);
    return { offset: part.offset, size: clamp(part.size + delta, limits.smallest, most) };
  }
  if (grip === "start") {
    const offset = clamp(part.offset + delta, Math.max(limits.before, stop - limits.largest), stop - limits.smallest);
    return { offset, size: alignDown(stop - offset) };
  }
  return { offset: clamp(part.offset + delta, limits.before, limits.after - part.size), size: part.size };
}

/** The drive from end to end, where partitions are dragged to their new size and place. */
export function EditorBar({ layout, limits }: { layout: () => Layout; limits: () => Limits | null }) {
  const [width, resize] = createSignal(0);
  const pieces = createMemo<Piece[]>(() =>
    [
      ...layout().parts.map((part) => ({ key: part.key, span: part as Span, part, tone: toneOf(part.key) })),
      ...gaps(layout()).map((gap) => ({ key: `free:${gap.offset}`, span: gap, part: null, tone: 0 })),
    ].sort((a, b) => a.span.offset - b.span.offset),
  );
  const fitted = createMemo(() => fit(pieces().map(({ span }) => span.size), width(), GAP, SLIVER));
  let held: { part: Part; limits: Limits; scale: number } | null = null;

  const drag = (grip: Grip) => ({
    start: () => {
      const part = untrack(pieces).find(({ key }) => key === untrack(selected))?.part;
      const within = untrack(limits);
      held = part && within ? { part, limits: within, scale: untrack(fitted).pixelsPerByte } : null;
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
  });

  function Handle({ left, grip }: { left: number; grip: Grip }) {
    return (
      <view
        class="absolute items-center justify-center"
        style={{ inset: [0, null, 0, left - 12], width: 24 }}
        focusable={false}
        onDrag={drag(grip)}
      >
        <view
          class="rounded-full bg-accent"
          style={{ width: 8, height: 44, boxShadow: { blur: 0, y: 0, color: "#00000000" } }}
        />
      </view>
    );
  }

  return (
    <view
      class="shrink-0"
      style={{ height: HEIGHT }}
      onLayout={resize}
      focusGroup
      accessibility={{ role: "group", label: t("disks-editor-layout") }}
    >
      {() =>
        pieces().map(({ key, span, part, tone }, index) => {
          const at = fitted().placed[index]!;
          const chosen = selected() === key;
          const within = limits();
          const loose = chosen && part && within?.movable;
          return (
            <view
              class="absolute top-0 group"
              style={{ width: at.width, height: HEIGHT, x: at.left }}
              accessibility={{ role: "radio", label: part?.title ?? t("disks-free-space"), checked: chosen }}
              onClick={() => select(key)}
              onDrag={loose ? drag("move") : undefined}
            >
              <view
                class="absolute inset-0 rounded-row overflow-hidden"
                style={{
                  background: part ? undefined : colors.raised,
                  groupHover: part ? undefined : { background: colors.hover },
                }}
              >
                {part && (
                  <view
                    class="absolute inset-0"
                    style={{ background: tones[tone], opacity: part.pending ? 0.1 : 0.2, groupHover: { opacity: 0.26 } }}
                  />
                )}
                {part && part.used !== null && !part.replaced && (
                  <view
                    class="absolute left-0 right-0 bottom-0"
                    style={{ height: `${(part.used / part.size) * 100}%`, background: tones[tone], opacity: 0.32 }}
                  />
                )}
              </view>
              {(chosen || part?.pending) && (
                <view
                  class="absolute inset-0 rounded-row"
                  style={{ borderWidth: 2, borderColor: chosen ? colors.accent : colors.line }}
                />
              )}
              {at.width >= LABELLED && (
                <view class="absolute inset-0 flex-col justify-between px-3.5 py-3">
                  <view class="text-body font-semibold truncate">{part?.title ?? ""}</view>
                  <view class="text-caption truncate" style={{ color: part ? colors.text : colors.muted }}>
                    {part ? bytes(span.size) : t("disks-free", { size: bytes(span.size) })}
                  </view>
                </view>
              )}
            </view>
          );
        })
      }
      {() => {
        const index = pieces().findIndex(({ key }) => key === selected());
        const part = pieces()[index]?.part;
        const within = limits();
        if (!part || !within || (within.smallest === part.size && within.largest === part.size)) return;
        const at = fitted().placed[index]!;
        return (
          <>
            {within.movable && <Handle left={at.left} grip="start" />}
            <Handle left={at.left + at.width} grip="end" />
          </>
        );
      }}
    </view>
  );
}
