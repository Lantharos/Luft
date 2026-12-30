import {
  PictureTile,
  Section,
  Sections,
  SelectRow,
  Showcase,
  SliderRow,
  Switch,
  t,
  Tiles,
  ToggleTile,
} from "@luft/kontur";
import { change, read, toggleTile } from "../shared/controls";
import { computer, hardware } from "../shared/system";
import { MouseBody, Pad } from "./drawings";

const SCROLL = 1.5;

function speed(id: string, current: () => number, apply: (speed: number) => void, range = 1) {
  return (
    <SliderRow
      label={t(id)}
      step={0.025}
      current={() => (current() + range) / (2 * range)}
      apply={(amount) => apply(amount * 2 * range - range)}
    />
  );
}

function MouseOptions() {
  const choose = (right: boolean) => change({ "mouse.left-handed": right });
  return (
    <Section title={t("settings-mouse-mouse")}>
      <Showcase picture={<MouseBody size={1.2} choose={choose} />}>
        <SelectRow
          label={t("settings-mouse-primary-button")}
          current={() => read<boolean>("mouse.left-handed")}
          options={[
            [false, t("settings-mouse-primary-button-left")],
            [true, t("settings-mouse-primary-button-right")],
          ]}
          choose={choose}
        />
        {speed(
          "settings-mouse-speed",
          () => read<number>("mouse.speed"),
          (speed) => change({ "mouse.speed": speed }),
        )}
      </Showcase>
      <Tiles>
        <ToggleTile
          icon="gauge"
          label={t("settings-mouse-acceleration")}
          checked={() => read("mouse.accel-profile") !== "flat"}
          onChange={(on) => change({ "mouse.accel-profile": on ? "default" : "flat" })}
        />
        {toggleTile("mouse.natural-scroll", "settings-mouse-natural-scrolling", "mouse")}
      </Tiles>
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
            <Showcase picture={() => <Pad width={168} touching={!edge()} edge={edge()} corner={corner()} />}>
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
            </Showcase>
            <Tiles>
              <PictureTile
                label={t("settings-mouse-touchpad-scroll-with")}
                current={edge}
                options={[
                  [false, t("settings-mouse-touchpad-two-fingers")],
                  [true, t("settings-mouse-touchpad-scroll-edge")],
                ]}
                choose={(edge) =>
                  change({ "touchpad.edge-scrolling-enabled": edge, "touchpad.two-finger-scrolling-enabled": !edge })
                }
                picture={(edge, lit) => <Pad width={76} touching={!edge} edge={edge} lit={lit} />}
              />
              <PictureTile
                label={t("settings-mouse-touchpad-secondary-click")}
                current={corner}
                options={[
                  [false, t("settings-mouse-touchpad-two-fingers")],
                  [true, t("settings-mouse-touchpad-click-corner")],
                ]}
                choose={(corner) => change({ "touchpad.click-method": corner ? "areas" : "fingers" })}
                picture={(corner, lit) => <Pad width={76} touching={!corner} corner={corner} lit={lit} />}
              />
            </Tiles>
            <Tiles columns={3} narrowest={200} fill>
              {toggleTile("touchpad.tap-to-click", "settings-mouse-touchpad-tap", "hand")}
              {toggleTile("touchpad.natural-scroll", "settings-mouse-natural-scrolling", "move")}
              {toggleTile("touchpad.disable-while-typing", "settings-mouse-touchpad-disable-typing", "keyboard")}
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
