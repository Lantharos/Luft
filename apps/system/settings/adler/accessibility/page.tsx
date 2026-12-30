import { colors, formats, Icon, PictureTile, Section, Sections, Segmented, t, Tiles, ToggleTile } from "@luft/kontur";
import { amount, change, read, toggleTile } from "../shared/controls";
import { TypingAssists } from "../keyboard/page";
import { CURSOR_SIZES } from "../input/cursors/sizes";
import { computer } from "../shared/system";
import { Motion } from "./motion";

const LARGE_TEXT = 1.25;

const seconds = new Intl.NumberFormat(formats, {
  style: "unit",
  unit: "second",
  unitDisplay: "narrow",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
}).format;

/** How long to wait, inside the tile that turns waiting on. */
const wait = (name: string, id: string, min: number) => () =>
  amount(name, t(id), { min, max: 3, step: 0.1, format: seconds });

function Seeing() {
  const { screenReader } = computer();
  return (
    <Section title={t("settings-accessibility-seeing")}>
      <Tiles columns={screenReader ? 2 : 3}>
        {screenReader &&
          toggleTile("access.screen-reader-enabled", "settings-accessibility-screen-reader", "audio-lines")}
        {toggleTile("access.screen-magnifier-enabled", "settings-accessibility-zoom", "search", {
          extra: () =>
            amount("magnifier.mag-factor", t("settings-accessibility-zoom-level"), {
              min: 1.25,
              max: 8,
              step: 0.25,
              format: (factor) => t("settings-accessibility-zoom-factor", { factor }),
            }),
        })}
        <ToggleTile
          icon="type"
          label={t("settings-accessibility-large-text")}
          checked={() => read<number>("interface.text-scaling-factor") > 1}
          onChange={(large) => change({ "interface.text-scaling-factor": large ? LARGE_TEXT : 1 })}
        />
        {toggleTile("seeing.high-contrast", "settings-accessibility-high-contrast", "eye")}
      </Tiles>
      <PictureTile
        label={t("settings-accessibility-cursor-size")}
        current={() => read<number>("interface.cursor-size")}
        options={CURSOR_SIZES.map(([size, id]) => [size, t("settings-cursors-size-" + id)] as const)}
        choose={(size) => change({ "interface.cursor-size": size })}
        picture={(size, selected) => (
          <Icon
            name="mouse-pointer-2"
            size={Math.round(12 + size * 0.3)}
            color={() => (selected() ? colors.accent : colors.text)}
          />
        )}
      />
    </Section>
  );
}

function Pointing() {
  return (
    <Section title={t("settings-accessibility-pointing")}>
      <Tiles>
        {toggleTile("pointing.dwell-click-enabled", "settings-accessibility-dwell", "hourglass", {
          extra: wait("pointing.dwell-time", "settings-accessibility-dwell-time", 0.2),
        })}
        {toggleTile("pointing.secondary-click-enabled", "settings-accessibility-hold", "hand", {
          extra: wait("pointing.secondary-click-time", "settings-accessibility-hold-time", 0.5),
        })}
      </Tiles>
      <Tiles columns={3} fill>
        {toggleTile("typing.mousekeys-enable", "settings-accessibility-mouse-keys", "mouse")}
        {toggleTile("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer", "move")}
        {toggleTile("interface.locate-pointer", "settings-accessibility-locate-pointer", "square-mouse-pointer")}
      </Tiles>
    </Section>
  );
}

function Hearing() {
  return (
    <Section title={t("settings-accessibility-hearing")}>
      {toggleTile("wm.visual-bell", "settings-accessibility-flash", "sun", {
        extra: () => (
          <Segmented
            label={t("settings-accessibility-flash-type")}
            current={() => read<string>("wm.visual-bell-type")}
            options={[
              ["frame-flash", t("settings-accessibility-flash-window")],
              ["fullscreen-flash", t("settings-accessibility-flash-screen")],
            ]}
            choose={(type) => change({ "wm.visual-bell-type": type })}
          />
        ),
      })}
    </Section>
  );
}

export function Accessibility() {
  return (
    <Sections>
      <Motion />
      <Seeing />
      <TypingAssists />
      <Pointing />
      <Hearing />
    </Sections>
  );
}
