import { formats, NavTile, Section, Sections, SelectTile, SliderTile, t, Tiles } from "@luft/kontur";
import { amount, change, read, toggleTile } from "../shared/controls";
import { tint } from "../shared/tints";
import type { Navigation } from "../pages";
import { Copilot } from "./dictation";
import { InputSources, OwnLayouts } from "./sources";

const SLOWEST = 110;
const FASTEST = 10;
const caps = /^caps:|^ctrl:(nocaps|swapcaps)$/;
const capsActions = [
  ["", "settings-keys-caps-lock"],
  ["caps:ctrl_modifier", "settings-keys-ctrl"],
  ["caps:escape", "settings-keyboard-caps-lock-escape"],
  ["caps:swapescape", "settings-keyboard-caps-lock-swap-escape"],
  ["caps:none", "settings-keyboard-caps-lock-nothing"],
];
const delay = new Intl.NumberFormat(formats, { style: "unit", unit: "millisecond" }).format;

function CapsLock() {
  const keys = () => read<string[]>("sources.xkb-options");
  return (
    <SelectTile
      icon="lock"
      label={t("settings-keyboard-caps-lock")}
      current={() => keys().find((option) => caps.test(option)) ?? ""}
      options={capsActions.map(([id, name]) => [id!, t(name!)] as const)}
      choose={(id) =>
        change({ "sources.xkb-options": [...keys().filter((option) => !caps.test(option)), ...(id ? [id] : [])] })
      }
    />
  );
}

/** Settings that make typing easier, for this page and Accessibility. */
export function TypingAssists() {
  const assist = (setting: string, id: string, icon: string) =>
    toggleTile(`typing.${setting}-enable`, id, icon, {
      extra: () => amount(`typing.${setting}-delay`, t(id + "-delay"), { min: 100, max: 2000, step: 100, format: delay }),
    });
  return (
    <Section title={t("settings-accessibility-typing-assist")}>
      <Tiles>
        {toggleTile("access.screen-keyboard-enabled", "settings-accessibility-osk", "keyboard")}
        {toggleTile("typing.stickykeys-enable", "settings-accessibility-sticky-keys", "paperclip")}
        {assist("slowkeys", "settings-accessibility-slow-keys", "hourglass")}
        {assist("bouncekeys", "settings-accessibility-bounce-keys", "repeat-1")}
      </Tiles>
    </Section>
  );
}

function Typing() {
  const still = () => !read("keyboard.repeat");
  return (
    <Section title={t("settings-keyboard-typing")}>
      <Tiles>
        {toggleTile("keyboard.repeat", "settings-keyboard-repeat", "repeat")}
        {toggleTile("media.lock-key-notices", "settings-keyboard-lock-notices", "bell")}
        <SliderTile
          label={t("settings-keyboard-repeat-delay")}
          min={100}
          max={2000}
          step={50}
          current={() => read<number>("keyboard.delay")}
          apply={(value) => change({ "keyboard.delay": value })}
          disabled={still}
          format={delay}
        />
        <SliderTile
          label={t("settings-keyboard-repeat-speed")}
          step={0.05}
          current={() => (SLOWEST - read<number>("keyboard.repeat-interval")) / (SLOWEST - FASTEST)}
          apply={(speed) => change({ "keyboard.repeat-interval": Math.round(SLOWEST - speed * (SLOWEST - FASTEST)) })}
          disabled={still}
        />
      </Tiles>
    </Section>
  );
}

export function Keyboard({ open, visible }: Navigation) {
  return (
    <Sections>
      <InputSources />
      <Tiles fill>
        {visible("shortcuts") && (
          <NavTile
            icon="keyboard"
            plate={tint("devices")}
            label={t("settings-shortcuts-title")}
            onClick={() => open("shortcuts")}
          />
        )}
        <CapsLock />
      </Tiles>
      <Copilot />
      <Typing />
      <TypingAssists />
      <OwnLayouts />
    </Sections>
  );
}
