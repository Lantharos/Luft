import { createMemo, createSignal, onKey } from "@lantharos/adler";
import {
  bytes,
  dialogOpen,
  Empty,
  Loading,
  Segmented,
  Spinner,
  t,
  textFocused,
  ToolbarButton,
} from "@lantharos/kontur";
import { SizeList } from "./list.tsx";
import { Reclaiming } from "./reclaim.tsx";
import { measured, parts, path, refresh, up, view } from "./state.ts";
import { folderTiles, partTiles } from "./tiles.ts";
import { Treemap } from "./treemap.tsx";

const [listed, list] = createSignal(false);
const scanning = createMemo(() => !!measured()?.scanning);

export function SpaceActions() {
  return (
    <view class="items-center gap-2 mr-2">
      {() =>
        scanning() ? (
          <view class="size-8 items-center justify-center">
            <Spinner size={16} />
          </view>
        ) : (
          <ToolbarButton icon="refresh-cw" label={t("disks-space-refresh")} onClick={refresh} />
        )
      }
      <Segmented
        label={t("disks-space-view")}
        value={listed}
        options={[
          [false, t("disks-space-view-map")],
          [true, t("disks-space-view-list")],
        ]}
        icons={(on) => (on ? "list" : "layout-grid")}
        onChange={list}
      />
    </view>
  );
}

/** How much there is, or how much has been measured so far. */
function status() {
  const now = measured();
  const shown = view();
  if (!now) return "";
  const missing = now.unreadable && !parts() ? [t("disks-space-unreadable", { count: now.unreadable })] : [];
  if (now.scanning) return [t("disks-space-measuring", { count: now.totalItems }), ...missing].join(" · ");
  if (parts()) return bytes(parts()!.reduce((sum, { size }) => sum + size, 0));
  return shown ? [t("disks-space-total", { size: bytes(shown.size), count: shown.items }), ...missing].join(" · ") : "";
}

const tiles = createMemo(() => {
  if (parts()) return partTiles(parts()!);
  return view() ? folderTiles(view()!) : [];
});
const state = createMemo(() => {
  if (tiles().length) return "filled";
  return view() && !scanning() ? "empty" : "waiting";
});
const reclaim = createMemo(() => (path().length ? null : (measured()?.reclaim ?? null)));

export function SpacePage() {
  onKey((key) => {
    if (dialogOpen() || textFocused() || (key.key !== "BackSpace" && !(key.alt && key.key === "Up"))) return;
    up();
    return true;
  });
  return (
    <view class="flex-col grow gap-7">
      <view class="flex-col grow shrink-0 gap-3">
        {() => state() !== "empty" && <view class="text-body text-muted tabular-nums">{status}</view>}
        {() => {
          if (state() === "empty") return <Empty icon="folder" title={t("disks-space-empty")} />;
          if (state() === "waiting") return <Loading label={t("disks-space-folders")} />;
          return listed() ? <SizeList tiles={tiles} /> : <Treemap tiles={tiles} />;
        }}
      </view>
      {() => reclaim() && <Reclaiming reclaim={reclaim()!} />}
    </view>
  );
}
