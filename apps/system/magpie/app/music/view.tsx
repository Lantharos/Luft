import { createEffect, createMemo, createSignal, windowFullscreen } from "@lantharos/adler";
import { createSelection, enter, Icon, List, t } from "@lantharos/kontur";
import { visualizer } from "../commands.ts";
import { clock } from "../playback/clock.ts";
import { stayAwake } from "../shell/awake.ts";
import { stir, toggleFullscreen } from "../shell/fullscreen.ts";
import { twice } from "../shell/clicks.ts";
import { stageMargin, stageRadius, stageShadow } from "../shell/stage.tsx";
import { Cover, tint } from "./cover.tsx";
import { SongDock } from "./dock.tsx";
import { jumpTo, playing, queue, song } from "./player.ts";
import { artistOf, common, titleOf, type Song } from "./queue.ts";

const GAP = 8;
/** How narrow the songs get beside the cover, before they go under it. */
const NARROWEST = 280;
const [ROW, TWO_LINES] = [42, 52];

/** The songs that play after each other, under what they have in common. */
function Queue() {
  const shared = createMemo(() => common(queue()));
  const various = () => shared().artist === undefined;
  const selection = createSelection(queue, ({ path }) => path, { multiple: false });
  createEffect(() => {
    const now = song();
    if (now) selection.select(now.path);
  });
  const number = (item: Song) =>
    shared().album ? (item.track ?? queue().indexOf(item) + 1) : queue().indexOf(item) + 1;
  return (
    <List
      label={t("magpie-panel-queue")}
      items={queue}
      selection={selection}
      margin={10}
      rowHeight={() => (various() ? TWO_LINES : ROW)}
      name={titleOf}
      openOnClick
      onOpen={({ path }) => jumpTo(path)}
      lead={
        <view class="flex-col gap-0.5" style={{ padding: [22, 12, 16, 12] }}>
          <view class="font-semibold" style={{ fontSize: 27, lineHeight: 1.25 }}>
            {() => shared().album ?? shared().folder ?? t("magpie-panel-queue")}
          </view>
          {() => shared().artist && <view class="text-label text-muted truncate">{shared().artist}</view>}
        </view>
      }
    >
      {(item) => {
        const current = () => item().path === song()?.path;
        return (
          <view class="grow min-w-0 items-center gap-3 px-3">
            <view class="shrink-0 justify-center text-body text-muted tabular-nums" style={{ width: 22 }}>
              {() => (current() ? <Icon name={playing() ? "audio-lines" : "pause"} size={16} /> : number(item()))}
            </view>
            <view class="grow min-w-0 flex-col">
              <view class="truncate text-body" style={() => ({ fontWeight: current() ? 600 : 500 })}>
                {() => titleOf(item())}
              </view>
              {() => various() && <view class="truncate text-caption text-muted">{artistOf(item())}</view>}
            </view>
            <view class="text-body text-muted tabular-nums">{() => item().duration && clock(item().duration!)}</view>
          </view>
        );
      }}
    </List>
  );
}

/** Only the cover, for a window that's listened to rather than looked at. */
function Listening() {
  const [height, resize] = createSignal(0);
  return (
    <view
      class="grow min-h-0 flex-col items-center justify-center overflow-hidden"
      style={() => ({
        margin: stageMargin(true),
        radius: stageRadius(),
        background: tint(0.22, 0.16, { light: 255, dark: 10 }),
        gap: 24,
        settle: "smooth",
        ...enter(0, 0, 1, 180),
      })}
      onLayout={(_, height) => resize(height)}
      onClick={twice(toggleFullscreen)}
    >
      <Cover
        art={() => song()?.art}
        size={() => Math.min(560, Math.round(height() * 0.56))}
        style={{ radius: 15, boxShadow: { y: 14, blur: 50, color: "#00000050" } }}
      />
      <view class="flex-col items-center gap-1 px-6" style={{ maxWidth: 640 }}>
        <view class="font-semibold truncate" style={{ fontSize: 27, lineHeight: 1.25 }}>
          {() => song() && titleOf(song()!)}
        </view>
        <view class="text-label text-muted truncate">
          {() => song() && [artistOf(song()!), song()!.album].filter(Boolean).join(" · ")}
        </view>
      </view>
    </view>
  );
}

function Album() {
  const [width, setWidth] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const stacked = () => width() < NARROWEST * 2;
  const side = () =>
    stacked() ? Math.min(width(), Math.round(height() * 0.5)) : Math.min(height(), width() - GAP - NARROWEST);
  return (
    <view
      class="grow min-h-0"
      style={() => ({ direction: stacked() ? "column" : "row", gap: GAP, margin: stageMargin(true) })}
      onLayout={(width, height) => {
        setWidth(width);
        setHeight(height);
      }}
    >
      <view
        class="shrink-0 items-center justify-center overflow-hidden"
        style={() => ({
          width: stacked() ? undefined : side(),
          height: stacked() ? side() : undefined,
          radius: stageRadius(),
          background: tint(0.4, 0.4),
          boxShadow: stageShadow,
        })}
        onClick={twice(toggleFullscreen)}
      >
        <Cover art={() => song()?.art} size={side} />
      </view>
      <view
        class="grow min-w-0 min-h-0 flex-col overflow-hidden"
        style={() => ({ radius: stageRadius(), background: tint(0.14, 0.2), boxShadow: stageShadow, settle: "smooth" })}
      >
        <Queue />
      </view>
    </view>
  );
}

/** The song that's open. It goes on when something else is opened. */
export function SongView() {
  createEffect(() => windowFullscreen() && playing() && stayAwake());
  return (
    <view class="grow flex-col min-h-0" style={enter(0, 0, 0.985, 180)} onMove={stir}>
      {() => (windowFullscreen() || visualizer().on ? <Listening /> : <Album />)}
      <SongDock />
    </view>
  );
}
