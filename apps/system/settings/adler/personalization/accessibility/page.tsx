import {
  colors,
  Icon,
  localized,
  PictureTile,
  Section,
  Sections,
  Segmented,
  Spread,
  t,
  Tiles,
  ToggleTile,
  type PlainMessageId,
} from "@lantharos/kontur";
import { computer } from "../../commands";
import { CURSOR_SIZES } from "../../devices/input/cursors/sizes";
import { TypingAssists } from "../../devices/keyboard/page";
import { amount, toggleTile } from "../../shared/controls";
import { change, read, type SettingOf } from "../../shared/settings";
import { Motion } from "./motion";

const LARGE_TEXT = 1.25;

const seconds = localized(
  (formats) =>
    new Intl.NumberFormat(formats, {
      style: "unit",
      unit: "second",
      unitDisplay: "narrow",
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }),
);

/** How long to wait, inside the tile that turns waiting on. */
const wait = (name: SettingOf<number>, id: PlainMessageId, min: number) => () =>
  amount(name, t(id), { min, max: 3, step: 0.1, format: seconds().format });

const factor = () => read("magnifier.mag-factor");

const LINE = "Aa Bb Cc Dd Ee Ff Gg";
const SIZE = 20;
/** How big the magnifier itself is, in use and put down. */
const RAISED = 1.12;
const RESTING = 0.8;

/** Some text, and what the middle of it looks like through the magnifier. */
function Magnified() {
  const on = () => read("access.screen-magnifier-enabled") === true;
  const rim = () => (on() ? colors.accent : { light: "#b9b5ae", dark: "#6b6865" });
  return (
    <view class="absolute inset-0 items-center justify-center">
      <view class="absolute text-title font-semibold text-muted">{LINE}</view>
      <view
        class="absolute size-[92px] items-center justify-center"
        style={() => ({ scale: on() ? RAISED : RESTING, settle: "smooth" })}
      >
        <view
          class="absolute w-3 h-9 rounded-full"
          style={() => ({ round: true, x: 41, y: 41, rotate: -45, background: rim() })}
        />
        <view class="absolute inset-0 rounded-full" style={() => ({ round: true, background: rim() })} />
        <view
          class="size-[82px] shrink-0 rounded-full overflow-hidden items-center justify-center bg-surface"
          style={{ round: true }}
        >
          <view
            class="font-semibold shrink-0"
            style={() => ({ fontSize: on() ? (SIZE * Math.min(factor(), 4)) / RAISED : SIZE / RESTING })}
          >
            {LINE}
          </view>
        </view>
      </view>
    </view>
  );
}

function Seeing() {
  const { screenReader } = computer();
  return (
    <Section title={t("settings-accessibility-seeing")}>
      <Spread share={0.56}>
        {toggleTile("access.screen-magnifier-enabled", "settings-accessibility-zoom", "search", {
          picture: <Magnified />,
          extra: () =>
            amount("magnifier.mag-factor", t("settings-accessibility-zoom-level"), {
              min: 1.25,
              max: 8,
              step: 0.25,
              format: (factor) => t("settings-accessibility-zoom-factor", { factor }),
            }),
        })}
        {screenReader &&
          toggleTile("access.screen-reader-enabled", "settings-accessibility-screen-reader", "audio-lines")}
        <ToggleTile
          icon="type"
          label={t("settings-accessibility-large-text")}
          checked={() => read("interface.text-scaling-factor") > 1}
          onChange={(large) => change({ "interface.text-scaling-factor": large ? LARGE_TEXT : 1 })}
        />
        {toggleTile("seeing.high-contrast", "settings-accessibility-high-contrast", "eye")}
      </Spread>
      <PictureTile
        label={t("settings-accessibility-cursor-size")}
        value={() => read("interface.cursor-size")}
        options={CURSOR_SIZES.map(([size, id]) => [size, t(`settings-cursors-size-${id}`)] as const)}
        onChange={(size) => change({ "interface.cursor-size": size })}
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
      <Tiles columns={3} narrowest={150} fill>
        {toggleTile("typing.mousekeys-enable", "settings-accessibility-mouse-keys", "mouse", { tall: true })}
        {toggleTile("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer", "move", { tall: true })}
        {toggleTile("interface.locate-pointer", "settings-accessibility-locate-pointer", "square-mouse-pointer", {
          tall: true,
        })}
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
            value={() => read("wm.visual-bell-type")}
            options={[
              ["frame-flash", t("settings-accessibility-flash-window")],
              ["fullscreen-flash", t("settings-accessibility-flash-screen")],
            ]}
            onChange={(type) => change({ "wm.visual-bell-type": type })}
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
