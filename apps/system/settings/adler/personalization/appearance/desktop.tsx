import { createMemo, createSignal } from "@lantharos/adler";
import { colors, Icon, Section, Sections, Switch, t, Tiles } from "@lantharos/kontur";
import { optionsTile, pictures, toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { Desktop } from "../taskbar/desktop";

const HEIGHT = 200;
const places = [
  ["home", "house"],
  ["trash", "trash-2"],
  ["drives", "hard-drive"],
  ["network", "network"],
] as const;
const sizes = { small: 18, medium: 24, large: 30 };
const scattered = [
  [0.12, 0.16],
  [0.61, 0.1],
  [0.3, 0.5],
  [0.68, 0.56],
] as const;

function Places() {
  const [width, resize] = createSignal(0);
  const size = createMemo(() => sizes[read("desktop.size")]);
  const shown = createMemo(() => (read("desktop.icons") ? places.filter(([id]) => read(`desktop.${id}`)) : []));
  const free = createMemo(() => read("desktop.arrangement") === "free");
  return (
    <view class="absolute inset-0" onLayout={resize}>
      {() =>
        shown().map(([, icon], i) => {
          const side = size() + 16;
          const [x, y] = scattered[i]!;
          return (
            <view
              class="absolute items-center justify-center bg-black/40 rounded-small"
              style={{
                width: side,
                height: side,
                x: free() ? Math.round(x * width()) : 14 + Math.floor(i / 2) * (side + 7),
                y: free() ? Math.round(y * HEIGHT) : 10 + (i % 2) * (side + 5),
              }}
            >
              <Icon name={icon} size={size()} color="#ffffff" />
            </view>
          );
        })
      }
    </view>
  );
}

const spots = {
  grid: [0, 1, 2, 3, 4, 5].map((i) => [(i % 3) * 19, Math.floor(i / 3) * 19]),
  free: [
    [3, 0],
    [32, 5],
    [14, 15],
    [44, 20],
    [0, 24],
  ],
};

/** Icons in rows, or wherever they were left. */
function Arranged({ free, selected }: { free: boolean; selected: () => boolean }) {
  return (
    <view style={{ width: 54, height: 34 }}>
      {spots[free ? "free" : "grid"].map(([x, y]) => (
        <view
          class="absolute"
          style={() => ({
            x,
            y,
            width: 13,
            height: 13,
            radius: 4,
            background: selected() ? colors.accent : colors.text,
          })}
        />
      ))}
    </view>
  );
}

function Shown() {
  return (
    <Switch
      label={t("settings-desktop-icons")}
      checked={() => read("desktop.icons")}
      onChange={(on) => change({ "desktop.icons": on })}
    />
  );
}

export function DesktopPage() {
  return (
    <Sections>
      <view style={{ height: HEIGHT }}>
        <Desktop>
          <Places />
        </Desktop>
      </view>
      <Section title={t("settings-desktop-icons")} action={<Shown />}>
        <Tiles>
          {pictures("desktop.arrangement", "settings-desktop-arrangement", ["grid", "free"], (value, selected) => (
            <Arranged free={value === "free"} selected={selected} />
          ))}
          {pictures("desktop.size", "settings-desktop-size", ["small", "medium", "large"], (size, selected) => (
            <Icon name="folder" size={sizes[size]} color={() => (selected() ? colors.accent : colors.text)} />
          ))}
        </Tiles>
        {optionsTile(
          "desktop.sort",
          "settings-desktop-sort",
          "arrow-down-wide-narrow",
          (["name", "kind", "modified"] as const).map((id) => [id, `settings-desktop-sort-${id}`] as const),
        )}
      </Section>
      <Section title={t("settings-desktop-shown")}>
        <Tiles columns={4} narrowest={150}>
          {places.map(([id, icon]) => toggleTile(`desktop.${id}`, `settings-desktop-${id}`, icon, { tall: true }))}
        </Tiles>
      </Section>
    </Sections>
  );
}
