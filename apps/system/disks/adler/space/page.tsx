import { createSignal } from "@lantharos/adler";
import { Segmented, t } from "@luft/kontur";
import { isProtected } from "../format.ts";
import { space } from "../state/drives.ts";
import { folder, parts, reclaim } from "../state/sample.ts";
import { SizeList } from "./list.tsx";
import { Reclaiming } from "./reclaim.tsx";
import { folderTiles, partTiles } from "./tiles.ts";
import { Treemap } from "./treemap.tsx";

const HEIGHT = 324;
const [listed, list] = createSignal(false);

export function SpaceActions() {
  return (
    <view class="mr-2">
      <Segmented
        label={t("disks-space-view")}
        current={listed}
        options={[
          [false, t("disks-space-view-map")],
          [true, t("disks-space-view-list")],
        ]}
        icons={(on) => (on ? "list" : "layout-grid")}
        choose={list}
      />
    </view>
  );
}

export function SpacePage() {
  const [opened, open] = createSignal(false);
  const onOpen = () => open(true);
  return (
    <view class="flex-col gap-7">
      {() => {
        const tiles = isProtected(space()!) && !opened() ? partTiles(parts) : folderTiles(folder);
        return listed() ? (
          <SizeList tiles={tiles} onOpen={onOpen} />
        ) : (
          <Treemap tiles={tiles} height={HEIGHT} onOpen={onOpen} />
        );
      }}
      <Reclaiming reclaim={reclaim} />
    </view>
  );
}
