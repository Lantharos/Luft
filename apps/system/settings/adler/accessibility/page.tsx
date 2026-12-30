import { createMemo } from "@lantharos/adler";
import { colors, formats, Group, Icon, OptionTile, Section, Sections, SelectRow, SliderRow, SwitchRow, t, Tiles } from "@luft/kontur";
import { change, options, read, toggle } from "../shared/controls";
import { TypingAssists } from "../keyboard/page";
import { CURSOR_SIZES } from "../input/cursors/sizes";
import { computer } from "../shared/system";

const LARGE_TEXT = 1.25;
const modes = { full: "sparkles", reduced: "move-horizontal", off: "pause" };
type Mode = keyof typeof modes;

const seconds = new Intl.NumberFormat(formats, {
  style: "unit",
  unit: "second",
  unitDisplay: "narrow",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
}).format;

function Motion() {
  const selected = createMemo<Mode>(() => {
    if (!read("interface.enable-animations")) return "off";
    return read("seeing.reduced-motion") === "reduce" ? "reduced" : "full";
  });
  const choose = (mode: Mode) =>
    change(
      mode === "off"
        ? { "interface.enable-animations": false }
        : {
            "interface.enable-animations": true,
            "seeing.reduced-motion": mode === "reduced" ? "reduce" : "no-preference",
          },
    );
  return (
    <Section title={t("settings-accessibility-motion")}>
      <Tiles columns={3} narrowest={130}>
        {(Object.keys(modes) as Mode[]).map((mode) => {
          const active = () => selected() === mode;
          return (
            <OptionTile label={t("settings-accessibility-motion-" + mode)} selected={active} onClick={() => choose(mode)}>
              {() => <Icon name={modes[mode]} size={26} color={active() ? colors.accent : colors.muted} />}
            </OptionTile>
          );
        })}
      </Tiles>
    </Section>
  );
}

/** A switch, and how long to wait once it’s on. */
function timed(enabled: string, time: string, id: string, min: number) {
  return [
    toggle(enabled, id),
    () =>
      read(enabled) && (
        <SliderRow
          label={t(id + "-time")}
          min={min}
          max={3}
          step={0.1}
          current={() => read<number>(time)}
          apply={(value) => change({ [time]: value })}
          format={seconds}
        />
      ),
  ];
}

function Seeing() {
  return (
    <Section title={t("settings-accessibility-seeing")}>
      <Group>
        {computer().screenReader && toggle("access.screen-reader-enabled", "settings-accessibility-screen-reader")}
        {toggle("access.screen-magnifier-enabled", "settings-accessibility-zoom")}
        {() =>
          read("access.screen-magnifier-enabled") && (
            <SliderRow
              label={t("settings-accessibility-zoom-level")}
              min={1.25}
              max={8}
              step={0.25}
              current={() => read<number>("magnifier.mag-factor")}
              apply={(factor) => change({ "magnifier.mag-factor": factor })}
              format={(factor) => t("settings-accessibility-zoom-factor", { factor })}
            />
          )
        }
        <SwitchRow
          label={t("settings-accessibility-large-text")}
          checked={() => read<number>("interface.text-scaling-factor") > 1}
          onChange={(large) => change({ "interface.text-scaling-factor": large ? LARGE_TEXT : 1 })}
        />
        {toggle("seeing.high-contrast", "settings-accessibility-high-contrast")}
        <SelectRow
          label={t("settings-accessibility-cursor-size")}
          current={() => read<number>("interface.cursor-size")}
          options={CURSOR_SIZES.map(([size, id]) => [size, t("settings-cursors-size-" + id)] as const)}
          choose={(size) => change({ "interface.cursor-size": size })}
        />
      </Group>
    </Section>
  );
}

export function Accessibility() {
  return (
    <Sections>
      <Motion />
      <Seeing />
      <TypingAssists />
      <Section title={t("settings-accessibility-pointing")}>
        <Group>
          {toggle("typing.mousekeys-enable", "settings-accessibility-mouse-keys")}
          {timed("pointing.dwell-click-enabled", "pointing.dwell-time", "settings-accessibility-dwell", 0.2)}
          {timed("pointing.secondary-click-enabled", "pointing.secondary-click-time", "settings-accessibility-hold", 0.5)}
          {toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer")}
          {toggle("interface.locate-pointer", "settings-accessibility-locate-pointer")}
        </Group>
      </Section>
      <Section title={t("settings-accessibility-hearing")}>
        <Group>
          {toggle("wm.visual-bell", "settings-accessibility-flash")}
          {() =>
            read("wm.visual-bell") &&
            options("wm.visual-bell-type", "settings-accessibility-flash-type", [
              ["frame-flash", "settings-accessibility-flash-window"],
              ["fullscreen-flash", "settings-accessibility-flash-screen"],
            ])
          }
        </Group>
      </Section>
    </Sections>
  );
}
