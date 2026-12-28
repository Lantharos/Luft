import { KeyboardTools } from "../keyboard/dictation";
import { feed } from "@lantharos/adler";
import { IconButton, Switch, t } from "@luft/porcelain";
import { adjust, change, Group, heading, options, read, row, segment, select, stepper, toggle } from "../controls";
import { picker, type Choice } from "./shared";

const delay = (time: number) => t("settings-adler-delay", { time });
const speed = (v: number) => Math.round((v + 1) * 50) + "%";

function Inputs() {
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
        <Group>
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
        </Group>
      </>
    );
  };
}

export function Keyboard() {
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
      </Group>
    </>
  );
}

export function Mouse() {
  const enabled = () => read("touchpad.send-events") !== "disabled";
  return (
    <>
      {heading("settings-mouse-mouse")}
      <Group>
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
      </Group>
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
      <Group>
        {select("pen.hand", "settings-pen-hand", ["left", "right"])}
        {pressure("pen.pressure-curve", "settings-pen-tip-feel")}
        {pressure("pen.eraser-pressure-curve", "settings-pen-eraser-feel")}
      </Group>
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
