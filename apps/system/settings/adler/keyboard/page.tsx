import { formats, Group, LinkRow, Section, Sections, SelectRow, SliderRow, t } from "@luft/kontur";
import { adjust, change, read, toggle } from "../shared/controls";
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
    <SelectRow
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
  const assist = (setting: string, id: string) => [
    toggle(`typing.${setting}-enable`, id),
    () =>
      read(`typing.${setting}-enable`) &&
      adjust(`typing.${setting}-delay`, id + "-delay", { min: 100, max: 2000, step: 100, format: delay }),
  ];
  return (
    <Section title={t("settings-accessibility-typing-assist")}>
      <Group>
        {toggle("access.screen-keyboard-enabled", "settings-accessibility-osk")}
        {toggle("typing.stickykeys-enable", "settings-accessibility-sticky-keys")}
        {assist("slowkeys", "settings-accessibility-slow-keys")}
        {assist("bouncekeys", "settings-accessibility-bounce-keys")}
      </Group>
    </Section>
  );
}

export function Keyboard({ open, visible }: Navigation) {
  return (
    <Sections>
      {visible("shortcuts") && (
        <Group>
          <LinkRow icon="keyboard" label={t("settings-shortcuts-title")} onClick={() => open("shortcuts")} />
        </Group>
      )}
      <InputSources />
      <Copilot />
      <Section title={t("settings-keyboard-typing")}>
        <Group>
          {toggle("keyboard.repeat", "settings-keyboard-repeat")}
          {() =>
            read("keyboard.repeat") && (
              <>
                <SliderRow
                  label={t("settings-keyboard-repeat-delay")}
                  min={100}
                  max={2000}
                  step={50}
                  current={() => read<number>("keyboard.delay")}
                  apply={(value) => change({ "keyboard.delay": value })}
                  format={delay}
                />
                <SliderRow
                  label={t("settings-keyboard-repeat-speed")}
                  step={0.05}
                  current={() => (SLOWEST - read<number>("keyboard.repeat-interval")) / (SLOWEST - FASTEST)}
                  apply={(speed) =>
                    change({ "keyboard.repeat-interval": Math.round(SLOWEST - speed * (SLOWEST - FASTEST)) })
                  }
                />
              </>
            )
          }
          <CapsLock />
          {toggle("media.lock-key-notices", "settings-keyboard-lock-notices")}
        </Group>
      </Section>
      <TypingAssists />
      <OwnLayouts />
    </Sections>
  );
}
