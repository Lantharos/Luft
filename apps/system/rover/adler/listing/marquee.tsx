import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  onModifiers,
  tone,
  type Accessor,
  type Drag,
} from "@lantharos/adler";
import { colors, dialogOpen } from "@luft/porcelain";
import type { Browser } from "../model.ts";
import type { grid } from "./groups.ts";

export const gutter = 20;

export function marquee(
  app: Browser,
  groups: ReturnType<typeof grid>,
  width: Accessor<number>,
  offset: Accessor<number>,
) {
  const [box, draw] = createSignal<{ left: number; top: number; width: number; height: number } | null>(null);
  const visible = createMemo(() => !!box());
  let additive = false;
  let origin: { x: number; y: number; clientY: number; base: string[] } | undefined;
  let point: { x: number; y: number } | undefined;
  let last: string | undefined;
  onModifiers(({ ctrl, logo }) => (additive = ctrl || logo));

  function finish() {
    origin = point = undefined;
    last = undefined;
    draw(null);
  }
  createEffect(() => {
    app.files();
    app.list();
    finish();
  });

  function update() {
    if (!origin || !point) return;
    const y = point.y + offset();
    const left = Math.min(origin.x, point.x);
    const right = Math.max(origin.x, point.x);
    const top = Math.min(origin.y, y);
    const bottom = Math.max(origin.y, y);
    draw({ left, top, width: right - left, height: bottom - top });
    const cells = groups.intersection(left - gutter, right - gutter, top, bottom, width());
    if (last === cells.key) return;
    last = cells.key;
    app.choose([...origin.base, ...cells.uris()]);
  }

  const drag: Drag = {
    start(x, y) {
      if (app.menu() || dialogOpen() || !app.files().length) return;
      origin = {
        x,
        y: y + offset(),
        clientY: y,
        base: additive ? app.selectedEntries().map((entry) => entry.uri) : [],
      };
    },
    move(dx, dy) {
      if (!origin || (!point && Math.hypot(dx, dy) < 10)) return;
      point = { x: origin.x + dx, y: origin.clientY + dy };
      batch(update);
    },
    end: finish,
    cancel: finish,
  };
  const overlay = () =>
    visible() && (
      <view
        class="absolute rounded-md"
        style={() => {
          const area = box()!;
          return {
            inset: [area.top - offset(), null, null, area.left],
            width: area.width,
            height: area.height,
            background: tone(colors.accent) + "28",
            borderColor: colors.accent,
            borderWidth: 1,
          };
        }}
      />
    );
  return {
    drag,
    overlay,
    update,
    finish,
    clear: () => {
      if (!additive) app.select(null);
    },
  };
}
