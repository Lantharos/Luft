import {
  localized,
  NavTile,
  percent,
  Section,
  Sections,
  SelectTile,
  SliderTile,
  t,
  Tiles,
  type IconName,
} from "@lantharos/kontur";
import type { Navigation } from "../../pages";
import { amount, toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { Keycap } from "../input/drawings";
import { Copilot } from "./dictation";
import { InputSources, OwnLayouts } from "./sources";

const SLOWEST = 110;
const FASTEST = 10;
const caps = /^caps:|^ctrl:(nocaps|swapcaps)$/;
/** What Caps Lock can do, and what its key would then say. */
const capsActions = [
  ["", "settings-keys-caps-lock", "settings-keys-caps-lock"],
  ["caps:ctrl_modifier", "settings-keys-ctrl", "settings-keys-ctrl"],
  ["caps:escape", "settings-keyboard-caps-lock-escape", "settings-keys-escape"],
  ["caps:swapescape", "settings-keyboard-caps-lock-swap-escape", "settings-keys-escape"],
  ["caps:none", "settings-keyboard-caps-lock-nothing", null],
] as const;
const delay = localized((formats) => new Intl.NumberFormat(formats, { style: "unit", unit: "millisecond" }));

function CapsLock() {
  const keys = () => read("sources.xkb-options");
  const chosen = () => keys().find((option) => caps.test(option)) ?? "";
  const printed = () => capsActions.find(([id]) => id === chosen())?.[2];
  return (
    <SelectTile
      icon="lock"
      label={t("settings-keyboard-caps-lock")}
      picture={
        <Keycap width={112}>
          {() => {
            const name = printed();
            return name && t(name);
          }}
        </Keycap>
      }
      value={chosen}
      options={capsActions.map(([id, name]) => [id as string, t(name)] as const)}
      onChange={(id) =>
        change({ "sources.xkb-options": [...keys().filter((option) => !caps.test(option)), ...(id ? [id] : [])] })
      }
    />
  );
}

/** Settings that make typing easier, for this page and Accessibility. */
export function TypingAssists() {
  const assist = (
    setting: "slowkeys" | "bouncekeys",
    id: "settings-accessibility-slow-keys" | "settings-accessibility-bounce-keys",
    icon: IconName,
  ) =>
    toggleTile(`typing.${setting}-enable`, id, icon, {
      extra: () =>
        amount(`typing.${setting}-delay`, t(`${id}-delay`), { min: 100, max: 2000, step: 100, format: delay().format }),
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
          big
          label={t("settings-keyboard-repeat-delay")}
          min={100}
          max={2000}
          step={50}
          value={() => read("keyboard.delay")}
          onChange={(value) => change({ "keyboard.delay": value })}
          disabled={still}
          format={delay().format}
        />
        <SliderTile
          label={t("settings-keyboard-repeat-speed")}
          step={0.05}
          big
          format={percent}
          value={() => (SLOWEST - read("keyboard.repeat-interval")) / (SLOWEST - FASTEST)}
          onChange={(speed) =>
            change({ "keyboard.repeat-interval": Math.round(SLOWEST - speed * (SLOWEST - FASTEST)) })
          }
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
            picture={
              <view class="gap-2">
                <Keycap width={66}>{t("settings-keys-super")}</Keycap>
                <Keycap>C</Keycap>
              </view>
            }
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
