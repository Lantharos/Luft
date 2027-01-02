import {
  PictureTile,
  Section,
  Sections,
  Segmented,
  SliderTile,
  Spread,
  Switch,
  t,
  Tiles,
  ToggleTile,
} from "@lantharos/kontur";
import { change, read, toggleTile } from "../../shared/controls";
import { computer, hardware } from "../../shared/system";
import { MouseBody, Pad } from "./drawings";

const SCROLL = 1.5;

function speed(id: string, current: () => number, apply: (speed: number) => void, range = 1) {
  const end = (id: string) => <view class="shrink-0 text-caption text-muted">{t(id)}</view>;
  return (
    <SliderTile
      label={t(id)}
      before={end("settings-mouse-slower")}
      after={end("settings-mouse-faster")}
      step={0.025}
      value={() => (current() + range) / (2 * range)}
      onChange={(amount) => apply(amount * 2 * range - range)}
    />
  );
}

function MouseOptions() {
  const choose = (right: boolean) => change({ "mouse.left-handed": right });
  return (
    <Section title={t("settings-mouse-mouse")}>
      <Spread share={0.42}>
        <view class="grow flex-col rounded-group bg-raised p-1.5 gap-1">
          <view class="text-body font-medium truncate px-2.5 pt-2 pb-1">{t("settings-mouse-primary-button")}</view>
          <view
            class="grow flex-col items-center justify-center gap-4 pt-4 pb-2.5 rounded-row bg-surface"
            style={{ minHeight: 200 }}
          >
            <MouseBody size={1.2} choose={choose} />
            <Segmented
              label={t("settings-mouse-primary-button")}
              value={() => read<boolean>("mouse.left-handed")}
              options={[
                [false, t("settings-mouse-primary-button-left")],
                [true, t("settings-mouse-primary-button-right")],
              ]}
              onChange={choose}
            />
          </view>
        </view>
        {speed(
          "settings-mouse-speed",
          () => read<number>("mouse.speed"),
          (speed) => change({ "mouse.speed": speed }),
        )}
        <Tiles narrowest={150}>
          <ToggleTile
            tall
            icon="gauge"
            label={t("settings-mouse-acceleration")}
            checked={() => read("mouse.accel-profile") !== "flat"}
            onChange={(on) => change({ "mouse.accel-profile": on ? "default" : "flat" })}
          />
          {toggleTile("mouse.natural-scroll", "settings-mouse-natural-scrolling", "mouse", { tall: true })}
        </Tiles>
      </Spread>
    </Section>
  );
}

function TouchpadOptions() {
  const enabled = () => read("touchpad.send-events") !== "disabled";
  const edge = () =>
    read<boolean>("touchpad.edge-scrolling-enabled") && !read("touchpad.two-finger-scrolling-enabled");
  const corner = () => read("touchpad.click-method") === "areas";
  return (
    <Section
      title={t("settings-mouse-touchpad")}
      action={
        <Switch
          label={t("settings-mouse-touchpad-use")}
          checked={enabled}
          onChange={(on) => change({ "touchpad.send-events": on ? "enabled" : "disabled" })}
        />
      }
    >
      {() =>
        enabled() && (
          <>
            <Tiles>
              <PictureTile
                label={t("settings-mouse-touchpad-scroll-with")}
                value={edge}
                options={[
                  [false, t("settings-mouse-touchpad-two-fingers")],
                  [true, t("settings-mouse-touchpad-scroll-edge")],
                ]}
                onChange={(edge) =>
                  change({ "touchpad.edge-scrolling-enabled": edge, "touchpad.two-finger-scrolling-enabled": !edge })
                }
                picture={(edge, lit) => <Pad width={112} touching={!edge} edge={edge} lit={lit} />}
              />
              <PictureTile
                label={t("settings-mouse-touchpad-secondary-click")}
                value={corner}
                options={[
                  [false, t("settings-mouse-touchpad-two-fingers")],
                  [true, t("settings-mouse-touchpad-click-corner")],
                ]}
                onChange={(corner) => change({ "touchpad.click-method": corner ? "areas" : "fingers" })}
                picture={(corner, lit) => <Pad width={112} touching={!corner} corner={corner} lit={lit} />}
              />
            </Tiles>
            <Tiles>
              {speed(
                "settings-mouse-speed",
                () => read<number>("touchpad.speed"),
                (speed) => change({ "touchpad.speed": speed }),
              )}
              {speed(
                "settings-mouse-touchpad-scroll-speed",
                () => Math.log2(read<number>("touchpad.scroll-speed")),
                (speed) => change({ "touchpad.scroll-speed": 2 ** speed }),
                SCROLL,
              )}
            </Tiles>
            <Tiles columns={3} narrowest={150} fill>
              {toggleTile("touchpad.tap-to-click", "settings-mouse-touchpad-tap", "hand", { tall: true })}
              {toggleTile("touchpad.natural-scroll", "settings-mouse-natural-scrolling", "move", { tall: true })}
              {toggleTile("touchpad.disable-while-typing", "settings-mouse-touchpad-disable-typing", "keyboard", { tall: true })}
            </Tiles>
          </>
        )
      }
    </Section>
  );
}

export function Mouse() {
  const shown = (kind: "mouse" | "touchpad") => hardware()?.[kind] || computer().preview;
  return (
    <Sections>
      {() => shown("mouse") && <MouseOptions />}
      {() => shown("touchpad") && <TouchpadOptions />}
    </Sections>
  );
}
