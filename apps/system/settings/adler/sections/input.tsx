import { KeyboardTools } from "../keyboard/dictation";
import { createSignal, feed, textScale, tone } from "@lantharos/adler";
import { colors, Icon, IconButton, Switch, TextField, t } from "@luft/porcelain";
import { adjust, change, Group, heading, options, read, row, segment, select, stepper, toggle } from "../controls";
import { hardware, picker, type Choice } from "./shared";

const delay = (time: number) => t("settings-adler-delay", { time });
const speed = (v: number) => Math.round((v + 1) * 50) + "%";

export function Inputs() {
  const layouts = feed<Choice<string>[]>("settings.layouts");
  const sources = () => read<[string, string][]>("sources.sources");
  const move = (index: number, direction: number) => {
    const next = [...sources()];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    change({ "sources.sources": next });
  };
  return () => {
    const catalog = layouts();
    if (!catalog) return;
    const names = new Map(catalog.map(({ id, label }) => [id, label]));
    const items = sources();
    const active = new Set(items.filter(([type]) => type === "xkb").map(([, id]) => id));
    const choices = catalog.filter((layout) => !active.has(layout.id));
    return (
      <>
        {heading("settings-keyboard-sources")}
        <view class="flex-col px-1.5">
          {items.map(([type, id], i) =>
            row(
              type === "xkb" ? (names.get(id) ?? id) : id,
              <view class="gap-1 items-center">
                <IconButton
                  icon="arrow-up"
                  label={t("settings-keyboard-source-up")}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                />
                <IconButton
                  icon="arrow-down"
                  label={t("settings-keyboard-source-down")}
                  disabled={i === items.length - 1}
                  onClick={() => move(i, 1)}
                />
                <IconButton
                  icon="x"
                  label={t("settings-keyboard-source-remove")}
                  disabled={items.length === 1}
                  onClick={() => change({ "sources.sources": items.filter((_, n) => n !== i) })}
                />
              </view>,
            ),
          )}
          {choices.length > 0 &&
            picker(
              t("settings-keyboard-add-source"),
              choices,
              () => null,
              (id) => change({ "sources.sources": [...items, ["xkb", id]] }),
            )}
        </view>
      </>
    );
  };
}

export function Keyboard() {
  const [test, type] = createSignal("");
  const label = t("settings-adler-test-typing");
  const caps = /^caps:|^ctrl:(nocaps|swapcaps)$/;
  const keys = () => read<string[]>("sources.xkb-options");
  const options = [
    ["", "settings-keys-caps-lock"],
    ["caps:ctrl_modifier", "settings-keys-ctrl"],
    ["caps:escape", "settings-keyboard-caps-lock-escape"],
    ["caps:swapescape", "settings-keyboard-caps-lock-swap-escape"],
    ["caps:none", "settings-keyboard-caps-lock-nothing"],
  ];
  return (
    <>
      <Inputs />
      <view class="mt-3 mb-2">
        <TextField
          value={test}
          onChange={type}
          label={label}
          placeholder={label}
          leading={<Icon name="keyboard" size={18} />}
          trailing={() => test() && <IconButton label={t("settings-adler-clear-typing")} icon="x" onClick={() => type("")} />}
        />
      </view>
      <KeyboardTools />
      {heading("settings-keyboard-typing")}
      <Group>
        {toggle("keyboard.repeat", "settings-keyboard-repeat")}
        {adjust("keyboard.delay", "settings-keyboard-repeat-delay", 100, 2000, 50, delay)}
        {stepper(
          "settings-keyboard-repeat-speed",
          () => 120 - read<number>("keyboard.repeat-interval"),
          (v) => change({ "keyboard.repeat-interval": 120 - v }),
          10,
          110,
          5,
          (v) => delay(120 - v),
        )}
        {picker(
          t("settings-keyboard-caps-lock"),
          options.map(([id, name]) => ({ id, label: t(name) })),
          () => keys().find((s) => caps.test(s)) ?? "",
          (id) => change({ "sources.xkb-options": [...keys().filter((s) => !caps.test(s)), ...(id ? [id] : [])] }),
        )}
        {toggle("media.lock-key-notices", "settings-keyboard-lock-notices")}
      </Group>
      <TypingAssist />
    </>
  );
}

export function TypingAssist() {
  return (
    <>
      {heading("settings-accessibility-typing-assist")}
      <Group>
        {toggle("access.screen-keyboard-enabled", "settings-accessibility-osk")}
        <TypingOptions />
      </Group>
    </>
  );
}

export function TypingOptions() {
  return (
    <>
      {toggle("typing.stickykeys-enable", "settings-accessibility-sticky-keys")}
      {toggle("typing.slowkeys-enable", "settings-accessibility-slow-keys")}
      {() =>
        read<boolean>("typing.slowkeys-enable") &&
        adjust("typing.slowkeys-delay", "settings-accessibility-slow-keys-delay", 100, 2000, 100, delay)
      }
      {toggle("typing.bouncekeys-enable", "settings-accessibility-bounce-keys")}
      {() =>
        read<boolean>("typing.bouncekeys-enable") &&
        adjust("typing.bouncekeys-delay", "settings-accessibility-bounce-keys-delay", 100, 2000, 100, delay)
      }
    </>
  );
}

const shadow = { y: 3, blur: 7, color: "#00000030" };
const shell = { background: { light: "#dedbd6", dark: "#595754" }, boxShadow: shadow };
function MouseBody() {
  return (
    <view class="flex-col w-[62px] h-[98px] items-center rounded-[29px] overflow-hidden" style={shell}>
      <view class="w-full gap-[2px] h-[43px]">
        {[false, true].map((right) => (
          <view
            class="grow"
            style={() => ({
              background: read("mouse.left-handed") === right ? { light: "#979491", dark: "#e2dfda" } : colors.hover,
            })}
          />
        ))}
      </view>
      <view class="absolute top-3 w-2 h-5 bg-recess rounded-full" />
    </view>
  );
}

export function Mouse({ detected = false }: { detected?: boolean } = {}) {
  return (
    <>
      {() => (!detected || hardware()?.mouse !== false) && <MouseControls />}
      {() => (!detected || hardware()?.touchpad !== false) && <Touchpad />}
    </>
  );
}

function MouseControls() {
  const [width, resize] = createSignal(0);
  return (
    <>
      {heading("settings-mouse-mouse")}
      <view class="items-center gap-6" onLayout={(w) => resize(w)}>
        {() =>
          width() > 540 * textScale() && (
            <view class="px-6">
              <MouseBody />
            </view>
          )
        }
        <view class="flex-col grow min-w-0 px-1.5">
          {options("mouse.left-handed", "settings-mouse-primary-button", [
            [false, "settings-mouse-primary-button-left"],
            [true, "settings-mouse-primary-button-right"],
          ])}
          {adjust("mouse.speed", "settings-mouse-speed", -1, 1, 0.1, speed)}
          {row(
            t("settings-mouse-acceleration"),
            <Switch
              label={t("settings-mouse-acceleration")}
              checked={() => read("mouse.accel-profile") !== "flat"}
              onChange={(on) => change({ "mouse.accel-profile": on ? "default" : "flat" })}
            />,
          )}
          {toggle("mouse.natural-scroll", "settings-mouse-natural-scrolling")}
        </view>
      </view>
    </>
  );
}

function Touchpad() {
  const enabled = () => read("touchpad.send-events") !== "disabled";
  return (
    <>
      {heading(
        "settings-mouse-touchpad",
        <Switch
          label={t("settings-mouse-touchpad")}
          checked={enabled}
          onChange={(on) => change({ "touchpad.send-events": on ? "enabled" : "disabled" })}
        />,
      )}
      {() =>
        enabled() && (
          <Group>
            {adjust("touchpad.speed", "settings-mouse-touchpad-speed", -1, 1, 0.1, speed)}
            {adjust(
              "touchpad.scroll-speed",
              "settings-mouse-touchpad-scroll-speed",
              0.35,
              2.83,
              0.1,
              (v) => Math.round(v * 100) + "%",
            )}
            {toggle("touchpad.tap-to-click", "settings-mouse-touchpad-tap")}
            {toggle("touchpad.natural-scroll", "settings-mouse-touchpad-natural-scrolling")}
            {toggle("touchpad.disable-while-typing", "settings-mouse-touchpad-disable-typing")}
            {segment(
              "settings-mouse-touchpad-scroll-with",
              () => read<boolean>("touchpad.edge-scrolling-enabled") && !read("touchpad.two-finger-scrolling-enabled"),
              [
                [false, "settings-mouse-touchpad-two-fingers"],
                [true, "settings-mouse-touchpad-scroll-edge"],
              ],
              (edge) => change({ "touchpad.edge-scrolling-enabled": edge, "touchpad.two-finger-scrolling-enabled": !edge }),
            )}
            {segment(
              "settings-mouse-touchpad-secondary-click",
              () => read("touchpad.click-method") === "areas",
              [
                [false, "settings-mouse-touchpad-two-fingers"],
                [true, "settings-mouse-touchpad-click-corner"],
              ],
              (corner) => change({ "touchpad.click-method": corner ? "areas" : "fingers" }),
            )}
          </Group>
        )
      }
    </>
  );
}

function pressure(name: string, id: string) {
  const feels = Array.from({ length: 7 }, (_, i) => [
    Math.max(0, i - 3) * 25,
    Math.max(0, 3 - i) * 25,
    Math.min(100, 25 * (i + 1)),
    Math.min(100, 25 * (7 - i)),
  ]);
  const current = () => feels.findIndex((curve) => curve.every((v, index) => v === read<number[]>(name)[index]));
  return stepper(
    id,
    () => (current() < 0 ? 3 : current()),
    (index) => change({ [name]: feels[index] }),
    0,
    6,
    1,
    (v) => (v === 0 ? t("settings-pen-feel-soft") : v === 6 ? t("settings-pen-feel-firm") : String(v + 1)),
  );
}

function PenTest() {
  const [sheet, clear] = createSignal(0);
  const [marked, mark] = createSignal(false);
  return (
    <view
      class="relative h-[165px] rounded-[16px] overflow-hidden items-center justify-center bg-recess mb-3"
      accessibility={{ role: "group", label: t("settings-adler-pen-test") }}
    >
      {() =>
        !marked() && (
          <view class="text-sm text-muted gap-2 items-center">
            <Icon name="pen-line" color={colors.muted} size={17} />
            <view>{t("settings-adler-pen-test")}</view>
          </view>
        )
      }
      {() => {
        sheet();
        return (
          <ink
            class="absolute inset-0"
            tool={() => ({ color: tone(colors.text), width: 5, pressure: true })}
            eraser={14}
            onDrawn={() => mark(true)}
          />
        );
      }}
      {() =>
        marked() && (
          <view class="absolute top-2 right-2">
            <IconButton
              icon="eraser"
              label={t("settings-adler-pen-clear")}
              onClick={() => {
                clear((n) => n + 1);
                mark(false);
              }}
            />
          </view>
        )
      }
    </view>
  );
}

export function Pen() {
  const button = (name: string, id: string) => {
    const choices = ["right", "middle", "eraser", "screenshot", "gust", "back", "forward", "switch-monitor", "nothing"].filter(
      (action) => name !== "eraser-button" || action !== "eraser",
    );
    const key = "pen." + name + "-action";
    return picker(
      t(id),
      choices.map((id) => ({ id, label: t("settings-pen-action-" + id) })),
      () => read<string>(key),
      (action) => change({ [key]: action }),
    );
  };
  return (
    <>
      <PenTest />
      <view class="flex-col px-1.5">
        {select("pen.hand", "settings-pen-hand", ["left", "right"])}
        {pressure("pen.pressure-curve", "settings-pen-tip-feel")}
        {pressure("pen.eraser-pressure-curve", "settings-pen-eraser-feel")}
      </view>
      {heading("settings-pen-buttons")}
      <Group>
        {button("button", "settings-pen-lower-button")}
        {button("secondary-button", "settings-pen-upper-button")}
        {toggle("pen.eraser-button-mode", "settings-pen-eraser-erases", "default", "button")}
        {() => read("pen.eraser-button-mode") === "button" && button("eraser-button", "settings-pen-eraser")}
      </Group>
    </>
  );
}
