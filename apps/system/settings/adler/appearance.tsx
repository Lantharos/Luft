import { createMemo } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { change, read, row, segment } from "./controls";
import { details, type Destination, type Detail } from "./pages";
import { Preview } from "./wallpaper";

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

function Swatches() {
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
              style={() => ({ borderColor: active() ? colors.text : "#00000000" })}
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

export function Appearance({ open, visible }: { open: (id: Destination) => void; visible: (id: Destination) => boolean }) {
  const links = (Object.keys(details) as Detail[]).filter(visible);
  return (
    <view class="flex-col">
      {visible("wallpaper") && <Preview open={() => open("wallpaper")} />}
      <view class="flex-col px-2">
        {appearanceStyle()}
        <Swatches />
      </view>
      <view class="h-px bg-line mx-2 my-3" />
      {links
        .filter((_, i) => i % 2 === 0)
        .map((_, row) => (
          <view class="gap-8">
            {links.slice(row * 2, row * 2 + 2).map((id) => {
              const page = details[id];
              const title = t(page.title);
              return (
                <view
                  class="w-0 grow h-[46px] rounded-[11px] px-2 gap-3.5 items-center hover:bg-hover"
                  onClick={() => open(id)}
                  accessibility={{ role: "button", label: title }}
                >
                  <Icon name={page.icon} size={18} />
                  <view class="text-text text-[15px] font-medium grow truncate" style={{ shrink: 1 }}>
                    {title}
                  </view>
                  {"description" in page && <view class="text-muted text-sm">{page.description}</view>}
                  <Icon name="chevron-right" size={15} color={colors.muted} />
                </view>
              );
            })}
          </view>
        ))}
    </view>
  );
}
