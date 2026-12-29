import { app, createMemo, createSignal } from "@lantharos/adler";
import { colors, Icon } from "@luft/porcelain";
import { Group, read, select, toggle, heading } from "../controls";
import { Desktop } from "./desktop";
import { sample } from "./samples";

export function StartLooks() {
  const icons = createMemo(() => {
    const pinned = read<string[]>("luft.favorite-apps");
    const examples = ["rover", "terminal", "schelf", "settings", "keys", "disks", "terrarium", "barometer"].map(
      (id) => "com.lantharos." + id + ".desktop",
    );
    return Array.from(new Set([...pinned.slice(0, 6), ...examples]))
      .map((id) => app(id))
      .filter((info) => info.file && info.icon)
      .slice(0, 12);
  });
  return (
    <view class="gap-3 mb-5">
      {["panel", "palette"].map((look) => {
        const panel = look === "panel";
        return sample(
          "luft.gust-look",
          look,
          "settings-gust-look-" + look,
          234,
          <view class="absolute inset-0 flex-col items-center justify-end">
            <view
              class="flex-col gap-2 p-2 rounded-[12px] overflow-hidden"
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
                    .map((info) => <image src={info.icon} class="size-[19px]" fit="contain" />)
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
                  .map((info) => <image src={info.icon} class="size-3" fit="contain" />)
              }
            </view>
          </view>,
        );
      })}
    </view>
  );
}

const places = [
  ["home", "house"],
  ["trash", "trash-2"],
  ["drives", "hard-drive"],
  ["network", "network"],
] as const;
const sizes = { small: 18, medium: 24, large: 30 };
function Places() {
  const [widthAvailable, resize] = createSignal(0);
  const size = createMemo(() => sizes[read<keyof typeof sizes>("desktop.size")]);
  const visible = createMemo(() => places.filter(([id]) => read("desktop." + id)));
  const free = createMemo(() => read("desktop.arrangement") === "free");
  const offsets = [
    [0.12, 0.16],
    [0.61, 0.1],
    [0.3, 0.5],
    [0.68, 0.56],
  ] as const;
  return (
    <view class="absolute inset-0" onLayout={(w) => resize(w)}>
      {() =>
        read("desktop.icons") &&
        visible().map(([, icon], i) => {
          const width = size() + 16;
          const [x, y] = offsets[i]!;
          return (
            <view
              class="absolute items-center justify-center"
              style={{
                width,
                height: width,
                x: free() ? Math.round(x * widthAvailable()) : 14 + Math.floor(i / 2) * (width + 7),
                y: free() ? Math.round(y * 180) : 10 + (i % 2) * (width + 5),
              }}
            >
              <view class="bg-black/40 rounded-[9px] items-center justify-center w-full h-full">
                <Icon name={icon} size={size()} color="#ffffff" />
              </view>
            </view>
          );
        })
      }
    </view>
  );
}
export function DesktopOptions() {
  return (
    <>
      <view class="h-[180px] mb-3">
        <Desktop>
          <Places />
        </Desktop>
      </view>
      <Group>
        {toggle("desktop.icons", "settings-desktop-icons")}
        {select("desktop.arrangement", "settings-desktop-arrangement", ["grid", "free"])}
        {select("desktop.sort", "settings-desktop-sort", ["name", "kind", "modified"])}
        {select("desktop.size", "settings-desktop-size", ["small", "medium", "large"])}
      </Group>
      {heading("settings-desktop-shown")}
      <Group>
        {[0, 2].map((start) => (
          <view class="gap-10">
            {places.slice(start, start + 2).map(([id]) => (
              <view class="grow w-0 flex-col">{toggle("desktop." + id, "settings-desktop-" + id)}</view>
            ))}
          </view>
        ))}
      </Group>
    </>
  );
}
