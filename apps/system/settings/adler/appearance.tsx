import { createMemo, createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, language, t } from "@luft/porcelain";
import { change, read, row, segment } from "./controls";
import { details, type Destination, type Detail } from "./pages";
import { mainEdge, presetIn } from "../../../../packages/web/taskbar/src/index";
import { arrangement, bars, currentWallpaper } from "./visual/desktop";
import { NavGrid } from "./visual/navigation";

const accents = [
  ["settings-appearance-accent-wallpaper", "wallpaper"],
  ["settings-accent-honey", "#ebcd98"],
  ["settings-accent-coral", "#f19780"],
  ["settings-accent-rose", "#e8a6c9"],
  ["settings-accent-iris", "#baa6ff"],
  ["settings-accent-sky", "#88c2fb"],
  ["settings-accent-sea", "#7ad3bf"],
  ["settings-accent-leaf", "#aecf79"],
  ["settings-appearance-accent-white", "white"],
] as const;

export function Swatches() {
  const selected = createMemo(() =>
    read("luft.accent") === "custom" ? read<string>("luft.accent-color") : read<string>("luft.accent"),
  );
  const swatches = createMemo(() =>
    accents.some(([, value]) => value === selected())
      ? accents
      : [...accents, ["settings-appearance-accent-custom", selected()] as const],
  );
  return row(
    t("settings-appearance-accent"),
    <view class="items-center gap-1">
      {() =>
        swatches().map(([id, value]) => {
          const wallpaper = value === "wallpaper";
          const active = () => selected() === value;
          const color = wallpaper ? colors.raised : value === "white" ? "#ffffff" : value;
          return (
            <view
              class="size-8 p-0.5 rounded-full border-[2px] items-center justify-center group"
              style={() => ({ borderColor: active() ? colors.text : "#00000000", pressed: { opacity: 0.72 } })}
              accessibility={() => ({ role: "button", label: t(id), checked: active() })}
              onClick={() =>
                change(
                  wallpaper || value === "white"
                    ? { "luft.accent": value }
                    : { "luft.accent": "custom", "luft.accent-color": value },
                )
              }
            >
              <view
                class="size-6 items-center justify-center rounded-full group-hover:opacity-80"
                style={{ background: color, borderWidth: 1, borderColor: colors.line }}
              >
                {wallpaper ? (
                  <Icon name="image" size={15} />
                ) : (
                  () => active() && <Icon name="check" size={14} color="#202027" />
                )}
              </view>
            </view>
          );
        })
      }
    </view>,
  );
}

export function appearanceStyle() {
  return segment(
    "settings-appearance-style",
    () => (read("luft.dark-schedule") !== "off" ? "auto" : read("interface.color-scheme") === "prefer-dark" ? "dark" : "light"),
    [
      ["light", "settings-appearance-style-light"],
      ["dark", "settings-appearance-style-dark"],
      ["auto", "settings-appearance-style-auto"],
    ],
    (mode) =>
      change(
        mode === "auto"
          ? { "luft.dark-schedule": "sunset" }
          : {
              "luft.dark-schedule": "off",
              "interface.color-scheme": mode === "dark" ? "prefer-dark" : "default",
            },
      ),
  );
}

function LockClock() {
  const now = new Date();
  const date = new Intl.DateTimeFormat(language, { weekday: "long", month: "long", day: "numeric" }).format(now);
  const time = createMemo(() =>
    new Intl.DateTimeFormat(language, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
    })
      .formatToParts(now)
      .filter(({ type }) => type === "hour" || type === "minute")
      .map(({ value }) => value),
  );
  const face = () => read<string>("luft.lock-screen-clock");
  const above = () => read("luft.lock-screen-date") === "above";
  const caption = () => <view class="text-[11px] font-medium text-white">{date}</view>;
  return (
    <view class="absolute inset-0 flex-col items-center justify-center bg-black/30">
      {() => above() && caption()}
      <view
        class="text-white text-center tabular-nums"
        style={() => ({
          fontSize: face() === "stacked" ? 30 : 38,
          fontWeight: face() === "thin" ? 200 : face() === "heavy" ? 900 : 600,
          fontFamily: face() === "serif" ? "Noto Serif" : undefined,
          textShadow: { y: 1, blur: 5, color: "#00000065" },
        })}
      >
        {() => time().join(face() === "stacked" ? "\n" : ":")}
      </view>
      {() => !above() && caption()}
    </view>
  );
}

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
                {() =>
                  path() && <image class="absolute inset-0 w-full h-full group-hover:opacity-90" src={path()!} fit="cover" />
                }
                {id === "lock" && <LockClock />}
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
            icons: details.icons.description,
            pointer: details.pointer.description,
            text: details.text.description,
          }}
        />
      </view>
    </view>
  );
}
