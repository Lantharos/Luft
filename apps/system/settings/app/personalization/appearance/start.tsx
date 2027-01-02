import { createMemo } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import { colors, Icon, Sections, SelectTile, t, Tiles } from "@lantharos/kontur";
import { toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { WEB_SEARCH } from "../taskbar/start";
import { sample } from "./sample";

const HEIGHT = 200;
const fillers = ["rover", "terminal", "schelf", "settings", "keys", "disks", "terrarium", "barometer"].map(
  (id) => "com.lantharos." + id + ".desktop",
);

const pinned = () =>
  Array.from(new Set([...read("luft.favorite-apps").slice(0, 6), ...fillers]))
    .map((id) => app(id))
    .filter((info) => info.file && info.icon)
    .slice(0, 12)
    .map((info) => info.icon!);

function Look({ panel, icons }: { panel: boolean; icons: () => string[] }) {
  return (
    <view class="absolute inset-0 flex-col items-center justify-end">
      <view
        class="flex-col gap-2 p-2 rounded-row overflow-hidden"
        style={{
          width: panel ? "52%" : "76%",
          height: panel ? "68%" : "72%",
          margin: [0, 0, panel ? 7 : 15, 0],
          background: colors.glass,
          boxShadow: { y: 4, blur: 14, color: "#00000048" },
        }}
      >
        <view class="items-center gap-2">
          <view class="grow items-center gap-1.5 rounded-full h-4 bg-selected px-1.5">
            <Icon name="search" size={9} />
            <view class="h-[3px] w-1/2 rounded-full bg-muted opacity-60" />
          </view>
          {panel && <Icon name="list" size={12} />}
        </view>
        {!panel && (
          <view class="items-center justify-between">
            {Array.from({ length: 6 }, () => (
              <view class="h-1 w-1/8 rounded-full bg-selected" />
            ))}
          </view>
        )}
        <view class="gap-2 flex-wrap overflow-hidden">
          {() =>
            icons()
              .slice(0, panel ? 5 : 12)
              .map((src) => <image src={src} class="size-[19px]" fit="contain" />)
          }
        </view>
        {panel && (
          <view class="grow items-end justify-between">
            <Icon name="user-round" size={11} />
            <Icon name="power" size={11} />
          </view>
        )}
      </view>
      <view class="w-full bg-black/40 h-[19px] items-center justify-center gap-1.5">
        {() => read("luft.taskbar-gust-button") && <Icon name="layout-grid" size={9} color="#ffffff" />}
        {() =>
          icons()
            .slice(0, 4)
            .map((src) => <image src={src} class="size-3" fit="contain" />)
        }
      </view>
    </view>
  );
}

export function Start() {
  const icons = createMemo(pinned);
  return (
    <Sections>
      <Tiles>
        {(["panel", "palette"] as const).map((look) =>
          sample(
            "luft.gust-look",
            look,
            `settings-gust-look-${look}`,
            HEIGHT,
            <Look panel={look === "panel"} icons={icons} />,
          ),
        )}
      </Tiles>
      <Tiles columns={3} narrowest={190}>
        {toggleTile("luft.taskbar-gust-button", "settings-gust-button", "layout-grid")}
        {toggleTile("luft.gust-pin-new-apps", "settings-gust-pin-new-apps", "star")}
        <SelectTile
          icon="globe"
          label={t("settings-gust-web")}
          value={() => read("luft.search-web-engine")}
          options={WEB_SEARCH.map(({ value, label }) => [value, label] as const)}
          onChange={(engine) => change({ "luft.search-web-engine": engine })}
        />
      </Tiles>
    </Sections>
  );
}
