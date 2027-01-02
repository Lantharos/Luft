import { createMemo, type Color } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import { colors, Icon, Sections, t, Tiles } from "@lantharos/kontur";
import type { IconStyle } from "../../commands";
import { toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { sample } from "./sample";

const tints = [
  ["accent", ""],
  ["blue", "#3584e4"],
  ["teal", "#2190a4"],
  ["green", "#3a944a"],
  ["yellow", "#c88800"],
  ["orange", "#ed5b00"],
  ["red", "#e62d42"],
  ["pink", "#d56199"],
  ["purple", "#9141ac"],
  ["slate", "#6f8396"],
] as const;

const examples = [
  ["rover", "folder"],
  ["settings", "settings"],
  ["terminal", "terminal"],
  ["schelf", "shopping-bag"],
] as const;

const styles: IconStyle[] = ["default", "tinted", "clear", "monochrome"];

function accent(): Color {
  switch (read("luft.accent")) {
    case "custom":
      return read("luft.accent-color");
    case "white":
      return "#ffffff";
    default:
      return colors.accent;
  }
}

function Tint() {
  const chosen = createMemo(() => read("luft.app-icon-tint"));
  return (
    <view class="grow flex-col justify-between gap-3 px-4 pt-3 pb-3 rounded-group bg-raised">
      <view class="text-body font-medium">{t("settings-appearance-tint")}</view>
      <view
        class="items-center justify-between"
        focusGroup
        accessibility={{ role: "group", label: t("settings-appearance-tint") }}
      >
        {tints.map(([name, value]) => {
          const active = () => chosen() === value;
          const label = t(name === "accent" ? "settings-appearance-accent" : `settings-appearance-tint-${name}`);
          return (
            <view
              class="size-8 rounded-full items-center justify-center border-[2px] group"
              style={() => ({ borderColor: active() ? colors.accent : "#00000000" })}
              accessibility={() => ({ role: "radio", label, checked: active() })}
              onClick={() => change({ "luft.app-icon-tint": value })}
            >
              <view
                class="size-6 rounded-full items-center justify-center group-hover:opacity-80"
                style={() => ({ background: value || accent() })}
              >
                {!value && <Icon name="palette" size={14} color="#211f1d" />}
              </view>
            </view>
          );
        })}
      </view>
    </view>
  );
}

const icons = createMemo(() => examples.map(([id]) => app(`com.lantharos.${id}.desktop`).icon));

function Example({ style, index }: { style: IconStyle; index: number }) {
  const glyph = examples[index]![1];
  if (style === "default")
    return () => {
      const icon = icons()[index];
      return icon ? <image src={icon} class="size-11" fit="contain" /> : <Icon name={glyph} size={34} />;
    };
  const clear = style === "clear";
  return (
    <view
      class="size-11 items-center justify-center rounded-row overflow-hidden"
      style={{
        background: clear ? { dark: "#ffffff24", light: "#ffffff77" } : { dark: "#181817", light: "#f3f3ef" },
        borderWidth: clear ? 1 : 0,
        borderColor: "#ffffff66",
      }}
    >
      {style === "tinted" && (
        <view
          class="absolute inset-0 opacity-40"
          style={() => ({ background: read("luft.app-icon-tint") || accent() })}
        />
      )}
      <Icon name={glyph} size={27} />
    </view>
  );
}

/** A few of Luft’s own apps in one of the styles. */
export function Examples({ style, row }: { style: IconStyle; row?: boolean }) {
  return (
    <view class="gap-2.5" style={{ direction: row ? "row" : "column" }}>
      {[0, 2].map((first) => (
        <view class="gap-2.5">
          <Example style={style} index={first} />
          <Example style={style} index={first + 1} />
        </view>
      ))}
    </view>
  );
}

export function AppIcons() {
  return (
    <Sections>
      <Tiles columns={4} narrowest={140}>
        {styles.map((style) =>
          sample(
            "luft.app-icon-style",
            style,
            `settings-appearance-icons-${style === "default" ? "original" : style}`,
            140,
            <Examples style={style} />,
          ),
        )}
      </Tiles>
      {() => (
        <Tiles fill narrowest={360}>
          {read("luft.app-icon-style") === "tinted" && <Tint />}
          {toggleTile("luft.theme-apps", "settings-appearance-theme-apps", "blend")}
        </Tiles>
      )}
    </Sections>
  );
}
