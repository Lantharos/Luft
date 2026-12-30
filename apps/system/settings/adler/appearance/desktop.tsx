import { createMemo, createSignal } from "@lantharos/adler";
import { Group, Icon, Section, Sections, t } from "@luft/kontur";
import { read, select, toggle } from "../shared/controls";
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
  const size = createMemo(() => sizes[read<keyof typeof sizes>("desktop.size")]);
  const shown = createMemo(() => (read("desktop.icons") ? places.filter(([id]) => read("desktop." + id)) : []));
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

export function DesktopPage() {
  return (
    <Sections>
      <view style={{ height: HEIGHT }}>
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
      <Section title={t("settings-desktop-shown")}>
        <Group>{places.map(([id, icon]) => toggle("desktop." + id, "settings-desktop-" + id, { icon }))}</Group>
      </Section>
    </Sections>
  );
}
