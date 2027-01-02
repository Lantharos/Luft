import { createEffect, createMemo, onKey, onKeyRelease, windowFocused } from "@lantharos/adler";
import { colors, createTooltip, dialogOpen, PageBody, Scroll, t } from "@lantharos/kontur";
import { Board } from "../board/board.tsx";
import { Glyph } from "../board/cap.tsx";
import { NAMES, types } from "../board/codes.ts";
import type { Cap } from "../board/geometry.ts";
import { describe, describeLevel, levelName } from "../board/describe.ts";
import { typedLevel } from "../board/levels.ts";
import { isAltGr, isShift, type Viewer } from "./viewer.ts";

function Level({ viewer, level }: { viewer: Viewer; level: number }) {
  const sign = createMemo(() => {
    const levels = viewer.levels(viewer.selected());
    return levels[typedLevel(levels, level)]!;
  });
  const current = () => viewer.level() === level;
  const name = () => describe(sign(), viewer.layout.dead);
  const { hover, tooltip } = createTooltip(name);
  return (
    <view
      class="flex-col items-center gap-1 px-2 pt-2 pb-2 rounded-row"
      style={() => ({ width: 104, background: current() ? colors.selected : undefined })}
      accessibility={() => ({ role: "image", label: describeLevel(level, name()) })}
      onHover={hover}
    >
      <view class="items-center" style={{ height: 40 }}>
        {() => <Glyph symbol={sign()} size={30} />}
      </view>
      <view class="text-caption text-muted">{levelName(level)}</view>
      {tooltip}
    </view>
  );
}

/** A layout to look at, with the keys lit up that are pressed. */
export function ViewPage({ viewer }: { viewer: Viewer }) {
  const { selected, select, pressed, level, altGr } = viewer;
  onKey((key) => {
    const name = NAMES.get(key.code);
    if (!name || dialogOpen() || key.repeat) return;
    viewer.press(name, true);
    if (!types(name) || key.ctrl || key.logo) return;
    select(name);
    return true;
  });
  onKeyRelease(({ code }) => {
    const name = NAMES.get(code);
    if (name) viewer.press(name, false);
  });
  createEffect(() => {
    if (!windowFocused()) viewer.release();
  });
  const label = (cap: Cap) =>
    altGr && isAltGr(cap.name) ? t("keyboards-key-altgr") : /^[a-z]/.test(cap.label!) ? t("keyboards-key-" + cap.label) : cap.label!;
  return (
    <Scroll fill>
      <PageBody>
        <Board
          geometry={viewer.shape}
          levels={viewer.levels}
          layer={() => level() || null}
          label={label}
          selected={selected}
          pressed={(name) => pressed().has(name)}
          onPress={({ name, label }) => {
            if (!label) return () => select(name);
            return isShift(name) || (altGr && isAltGr(name)) ? () => viewer.latch(name) : undefined;
          }}
        />
        <view class="grow items-center justify-center gap-2">
          {[0, 1, ...(altGr ? [2, 3] : [])].map((level) => (
            <Level viewer={viewer} level={level} />
          ))}
        </view>
      </PageBody>
    </Scroll>
  );
}
