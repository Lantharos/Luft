import { app, createMemo, createSignal, type Color } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { Group, change, read, row, toggle } from "../controls";
import { sample } from "./samples";

const tints = [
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

function accent(): Color {
  switch (read("luft.accent")) {
    case "custom":
      return read<string>("luft.accent-color");
    case "white":
      return "#ffffff";
    default:
      return colors.accent;
  }
}

function Tint() {
  const choice = createMemo(() => read<string>("luft.app-icon-tint"));
  return row(
    t("settings-appearance-tint"),
    <view class="items-center gap-1 flex-wrap">
      {([["accent", ""], ...tints] as const).map(([name, value]) => {
        const active = () => choice() === value;
        const label = t(value ? "settings-appearance-tint-" + name : "settings-appearance-accent");
        return (
          <view
            class="size-8 rounded-full p-0.5 border-[2px] group"
            style={() => ({ borderColor: active() ? colors.text : "#00000000" })}
            accessibility={() => ({ role: "button", label, checked: active() })}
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
    </view>,
  );
}

const examples = [
  ["rover", "folder"],
  ["settings", "settings"],
  ["terminal", "terminal"],
  ["schelf", "shopping-bag"],
] as const;
const styles = ["default", "tinted", "clear", "monochrome"] as const;

export function AppIcons() {
  const [narrow, resize] = createSignal(false);
  const tint = createMemo(() => read<string>("luft.app-icon-tint") || accent());
  const original = createMemo(() => examples.map(([id]) => app("com.lantharos." + id + ".desktop").icon));
  function example(style: (typeof styles)[number], i: number) {
    const glyph = examples[i]![1];
    if (style === "default")
      return () =>
        original()[i] ? <image src={original()[i]!} class="size-12" fit="contain" /> : <Icon name={glyph} size={36} />;
    const clear = style === "clear";
    return (
      <view
        class="size-12 items-center justify-center rounded-[11px] overflow-hidden"
        style={{
          background: clear ? { dark: "#ffffff24", light: "#ffffff77" } : { dark: "#181817", light: "#f3f3ef" },
          borderWidth: clear ? 1 : 0,
          borderColor: "#ffffff66",
        }}
      >
        {style === "tinted" && <view class="absolute inset-0 opacity-40" style={() => ({ background: tint() })} />}
        <Icon name={glyph} size={29} />
      </view>
    );
  }
  return (
    <view class="flex-col gap-5" onLayout={(w) => resize(w < 596)}>
      {() => {
        const count = narrow() ? 2 : 4;
        return Array.from({ length: 4 / count }, (_, index) => (
          <view class="gap-2">
            {styles.slice(index * count, index * count + count).map((style) =>
              sample(
                "luft.app-icon-style",
                style,
                "settings-appearance-icons-" + (style === "default" ? "original" : style),
                182,
                <view class="flex-col gap-3">
                  <view class="gap-3">
                    {example(style, 0)}
                    {example(style, 1)}
                  </view>
                  <view class="gap-3">
                    {example(style, 2)}
                    {example(style, 3)}
                  </view>
                </view>,
              ),
            )}
          </view>
        ));
      }}
      <Group>
        {() => read("luft.app-icon-style") === "tinted" && <Tint />}
        {toggle("luft.theme-apps", "settings-appearance-theme-apps")}
      </Group>
    </view>
  );
}

export function Materials() {
  const frost = createMemo(() => read<number>("glass.rina-frost"));
  return (
    <view class="gap-2 mb-5">
      {["luca", "maris", "rina"].map((material) =>
        sample(
          "glass.material",
          material,
          "settings-appearance-glass-" + material,
          174,
          <view
            class="rounded-[19px] items-center justify-center overflow-hidden"
            style={{
              width: "78%",
              height: "60%",
              borderWidth: material === "rina" ? 1 : 0,
              borderColor: "#ffffff70",
              boxShadow: { y: 3, blur: 9, color: "#00000030" },
            }}
          >
            <view
              class="absolute inset-0 bg-surface"
              style={() => ({
                opacity: material === "maris" ? 0.89 : material === "luca" ? 0.62 : 0.16 + frost() * 0.48,
              })}
            />
            <view class="items-center gap-3">
              <view class="size-9 items-center justify-center bg-selected rounded-full">
                <Icon name="wifi" size={19} />
              </view>
              <view class="flex-col gap-2">
                <view class="h-[5px] w-14 bg-text rounded-full" />
                <view class="h-1 w-9 bg-muted rounded-full" />
              </view>
            </view>
          </view>,
        ),
      )}
    </view>
  );
}
