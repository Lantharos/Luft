import { LockPicture } from "./lock/preview";
import { createMemo, createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { read } from "./controls";
import { details, type Destination, type Detail } from "./pages";
import { mainEdge, presetIn } from "../../../../packages/web/taskbar/src/index";
import { arrangement, bars, currentWallpaper } from "./visual/desktop";
import { ExtensionRows } from "./extensions/page";
import { NavGrid } from "./visual/navigation";

function taskbarName() {
  const layout = arrangement();
  const settings = bars();
  const preset = presetIn(layout, settings);
  return t(preset ? "settings-taskbar-preset-" + preset : "settings-taskbar-shape-" + settings[mainEdge(layout)].shape);
}

function preview(title: string, icon: string, action: () => void, visual: Child, value?: Child) {
  return (
    <view
      class="w-0 grow flex-col rounded-[18px] bg-raised hover:bg-hover overflow-hidden group"
      style={{ pressed: { opacity: 0.84 } }}
      onClick={action}
      accessibility={{ role: "button", label: title }}
    >
      {visual}
      <view class="items-center h-11 gap-2.5 px-4">
        <Icon name={icon} size={17} />
        <view class="grow min-w-0 truncate text-sm font-medium">{title}</view>
        {value && <view class="text-[13px] text-muted">{value}</view>}
      </view>
    </view>
  );
}

export function Appearance({ open, visible }: { open: (id: Destination) => void; visible: (id: Destination) => boolean }) {
  const path = createMemo(currentWallpaper);
  const [width, resize] = createSignal(320);
  const links: Detail[] = (["taskbar", "glass", "desktop", "icons", "pointer", "text"] as Detail[]).filter(visible);
  const pictures = (["wallpaper", "lock"] as const).filter(visible);
  const style = () =>
    t(
      read("luft.dark-schedule") !== "off"
        ? "settings-appearance-style-auto"
        : read("interface.color-scheme") === "prefer-dark"
          ? "settings-appearance-style-dark"
          : "settings-appearance-style-light",
    );
  return (
    <view class="flex-col gap-2" onLayout={(w) => resize((w - 8) / 2)}>
      {!!pictures.length && (
        <view class="gap-2">
          {pictures.map((id) =>
            preview(
              t("settings-page-" + id),
              id === "lock" ? "lock" : "image",
              () => open(id),
              <view
                class="overflow-hidden bg-recess"
                style={() => ({ height: Math.round(((pictures.length === 1 ? width() * 2 + 8 : width()) * 9) / 16) })}
              >
                {id === "lock" ? (
                  <LockPicture />
                ) : (
                  () =>
                    path() && (
                      <image class="absolute inset-0 w-full h-full group-hover:opacity-90" src={path()!} fit="cover" />
                    )
                )}
              </view>,
            ),
          )}
        </view>
      )}
      {(visible("colors") || visible("themes")) && (
        <view class="gap-2">
          {visible("colors") &&
            preview(
              t("settings-page-colors"),
              "palette",
              () => open("colors"),
              <view class="h-[62px] items-center justify-center pt-3">
                {[colors.accent, "#e0a458", "#42a57d", "#3696d8", "#ad5cc8", "#de628d"].map((background) => (
                  <view
                    class="rounded-full"
                    style={() => ({
                      width: Math.min(38, width() * 0.14),
                      height: Math.min(38, width() * 0.14),
                      background,
                      margin: [0, -2, 0, -2],
                    })}
                  />
                ))}
              </view>,
              style,
            )}
          {visible("themes") &&
            preview(
              t("settings-page-themes"),
              "layers",
              () => open("themes"),
              <view class="h-[62px] items-center justify-center pt-3">
                {[colors.recess, "#eceae5", "#353330"].map((background, i) => (
                  <view
                    class="h-[42px] rounded-lg"
                    style={() => ({
                      background,
                      width: "27%",
                      margin: [0, -width() * 0.06, 0, -width() * 0.06],
                      boxShadow: { y: 2, blur: 6, color: "#00000033" },
                    })}
                  >
                    {() => i === 0 && path() && <image src={path()!} fit="cover" class="rounded-lg w-full h-full" />}
                  </view>
                ))}
              </view>,
            )}
        </view>
      )}
      <view class="mt-3 flex-col">
        <NavGrid
          ids={links}
          open={open}
          values={{
            taskbar: taskbarName,
            glass: details.glass.description,
          }}
        />
      </view>
      {visible("extensions") && <ExtensionRows page="appearance" />}
    </view>
  );
}
