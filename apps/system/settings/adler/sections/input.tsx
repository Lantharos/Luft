import { actionCard, tile, toggleTile } from "../visual/choices";
import { Slider } from "../devices/brightness";
import { PenButtons, PenDevices } from "../devices/pen";
import type { Navigation } from "../pages";
import { Copilot } from "../keyboard/dictation";
import { createSignal, textScale, tone } from "@lantharos/adler";
import { colors, Dialog, Button, Icon, IconButton, Switch, t, formats, percent } from "@luft/kontur";
import { adjust, change, Group, heading, options, read, segment, select, stepper, toggle } from "../controls";
import { MouseBody } from "../visual/devices";
import { computer, hardware, jump, picker, setDialog } from "./shared";
import { InputSources, OwnLayouts } from "../keyboard/sources";

const delay = new Intl.NumberFormat(formats, { style: "unit", unit: "millisecond" }).format;
const speed = (v: number) => percent((v + 1) / 2);

function repeatSlider(
  id: string,
  min: number,
  max: number,
  step: number,
  current: () => number,
  apply: (v: number) => void,
  reverse = false,
) {
  const label = t(id);
  const value = () => (reverse ? min + max - current() : current());
  return (
    <view class="grow w-0 min-w-[180px] gap-2 flex-col">
      <view class="items-center justify-between gap-2">
        <view class="grow min-w-0 text-body font-medium truncate">{label}</view>
        <view class="text-body text-muted tabular-nums">{() => delay(current())}</view>
      </view>
      <view>
        <Slider
          label={label}
          min={min}
          max={max}
          step={step}
          current={value}
          apply={(v) => apply(reverse ? min + max - v : v)}
          disabled={() => !read("keyboard.repeat")}
          format={(v) => delay(reverse ? min + max - v : v)}
        />
      </view>
    </view>
  );
}

export function Keyboard({ open, visible }: Navigation) {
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
      {visible("shortcuts") && <Group>{jump(t("settings-shortcuts-title"), () => open("shortcuts"))}</Group>}
      <InputSources />
      <Copilot />
      {heading("settings-keyboard-typing")}
      <view class="flex-wrap gap-3">
        {tile("keyboard.repeat", "settings-keyboard-repeat", "repeat")}
        {tile("media.lock-key-notices", "settings-keyboard-lock-notices", "lock-keyhole")}
      </view>
      <Group spaced>
        <view class="flex-wrap gap-6 pt-3">
          {repeatSlider(
            "settings-keyboard-repeat-delay",
            100,
            2000,
            50,
            () => read<number>("keyboard.delay"),
            (v) => change({ "keyboard.delay": v }),
          )}
          {repeatSlider(
            "settings-keyboard-repeat-speed",
            10,
            110,
            5,
            () => read<number>("keyboard.repeat-interval"),
            (v) => change({ "keyboard.repeat-interval": v }),
            true,
          )}
        </view>
        {picker(
          t("settings-keyboard-caps-lock"),
          options.map(([id, name]) => ({ id, label: t(name) })),
          () => keys().find((s) => caps.test(s)) ?? "",
          (id) => change({ "sources.xkb-options": [...keys().filter((s) => !caps.test(s)), ...(id ? [id] : [])] }),
        )}
      </Group>
      <view class="flex-col mt-3">
        <TypingAssist />
      </view>
      <OwnLayouts />
    </>
  );
}

export function TypingAssist() {
  const title = t("settings-accessibility-typing-assist");
  const open = () =>
    setDialog(() => () => (
      <Dialog
        title={title}
        size="large"
        actions={<Button primary label={t("ui-dialog-done")} onClick={() => setDialog(null)} />}
        onClose={() => setDialog(null)}
      >
        <view class="flex-col">
          <TypingOptions />
        </view>
      </Dialog>
    ));
  const count = () => ["stickykeys", "slowkeys", "bouncekeys"].filter((id) => read("typing." + id + "-enable")).length;
  return (
    <view class="gap-3 flex-wrap">
      {tile("access.screen-keyboard-enabled", "settings-accessibility-osk", "keyboard")}
      {actionCard(
        "settings-accessibility-typing-assist",
        "text-select",
        open,
        <view class="text-body truncate">
          {() => t("settings-accessibility-typing-assist-count", { count: count() })}
        </view>,
      )}
    </view>
  );
}

function TypingOptions() {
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

export function Mouse() {
  return (
    <>
      {() => (hardware()?.mouse || computer().preview) && <MouseControls />}
      {() => (hardware()?.touchpad || computer().preview) && <Touchpad />}
    </>
  );
}

function pointerSlider(name: string, id: string) {
  const scroll = name === "touchpad.scroll-speed";
  const range = scroll ? 1.5 : 1;
  const label = t(id);
  const value = () => read<number>(name);
  return (
    <view class="grow min-w-[190px] flex-col gap-1 py-2">
      <view class="text-label font-medium">{label}</view>
      <view class="items-center gap-3 text-caption text-muted">
        <view>{t("settings-mouse-slower")}</view>
        <Slider
          label={label}
          min={-range}
          max={range}
          step={0.05}
          current={() => (scroll ? Math.log2(value()) : value())}
          apply={(v) => change({ [name]: scroll ? 2 ** v : v })}
          format={(v) => (scroll ? percent(2 ** v) : speed(v))}
        />
        <view>{t("settings-mouse-faster")}</view>
      </view>
    </view>
  );
}

function MouseControls() {
  const [width, resize] = createSignal(0);
  return (
    <>
      {heading("settings-mouse-mouse")}
      <Group>
        <view class="items-center gap-6" onLayout={(w) => resize(w)}>
          {() =>
            width() > 540 * textScale() && (
              <view class="px-6">
                <MouseBody />
              </view>
            )
          }
          <view class="flex-col grow min-w-0">
            {options("mouse.left-handed", "settings-mouse-primary-button", [
              [false, "settings-mouse-primary-button-left"],
              [true, "settings-mouse-primary-button-right"],
            ])}
            {pointerSlider("mouse.speed", "settings-mouse-speed")}
          </view>
        </view>
      </Group>
      <view class="flex-wrap gap-3 mt-3">
        {toggleTile(
          "settings-mouse-acceleration",
          "gauge",
          () => read("mouse.accel-profile") !== "flat",
          (on) => change({ "mouse.accel-profile": on ? "default" : "flat" }),
        )}
        {tile("mouse.natural-scroll", "settings-mouse-natural-scrolling", "mouse")}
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
          <>
            <Group>
              <view class="flex-wrap gap-5">
                {pointerSlider("touchpad.speed", "settings-mouse-touchpad-speed")}
                {pointerSlider("touchpad.scroll-speed", "settings-mouse-touchpad-scroll-speed")}
              </view>
            </Group>
            <view class="gap-3 flex-wrap my-3">
              {tile("touchpad.tap-to-click", "settings-mouse-touchpad-tap", "hand")}
              {tile("touchpad.natural-scroll", "settings-mouse-touchpad-natural-scrolling", "square-mouse-pointer")}
              {tile("touchpad.disable-while-typing", "settings-mouse-touchpad-disable-typing", "keyboard")}
            </view>
            <Group>
              {segment(
                "settings-mouse-touchpad-scroll-with",
                () =>
                  read<boolean>("touchpad.edge-scrolling-enabled") && !read("touchpad.two-finger-scrolling-enabled"),
                [
                  [false, "settings-mouse-touchpad-two-fingers"],
                  [true, "settings-mouse-touchpad-scroll-edge"],
                ],
                (edge) =>
                  change({ "touchpad.edge-scrolling-enabled": edge, "touchpad.two-finger-scrolling-enabled": !edge }),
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
          </>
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
      class="relative h-[165px] rounded-group overflow-hidden items-center justify-center bg-recess mb-3"
      accessibility={{ role: "group", label: t("settings-pen-test") }}
    >
      {() =>
        !marked() && (
          <view class="text-body text-muted gap-2 items-center">
            <Icon name="pen-line" color={colors.muted} size={17} />
            <view>{t("settings-pen-test")}</view>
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
              label={t("settings-pen-clear")}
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
  return (
    <>
      <PenTest />
      <Group>
        {select("pen.hand", "settings-pen-hand", ["left", "right"])}
        {pressure("pen.pressure-curve", "settings-pen-tip-feel")}
        {pressure("pen.eraser-pressure-curve", "settings-pen-eraser-feel")}
      </Group>
      <PenButtons />
      <PenDevices />
    </>
  );
}
