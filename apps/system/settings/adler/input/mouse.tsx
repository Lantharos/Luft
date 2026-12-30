import { Group, Section, Sections, SelectRow, SliderRow, SwitchRow, t } from "@luft/kontur";
import { change, options, read, toggle } from "../shared/controls";
import { computer, hardware } from "../shared/system";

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
  return (
    <Section title={t("settings-mouse-mouse")}>
      <Group>
        {options("mouse.left-handed", "settings-mouse-primary-button", [
          [false, "settings-mouse-primary-button-left"],
          [true, "settings-mouse-primary-button-right"],
        ])}
        {speed(
          "settings-mouse-speed",
          () => read<number>("mouse.speed"),
          (speed) => change({ "mouse.speed": speed }),
        )}
        <SwitchRow
          label={t("settings-mouse-acceleration")}
          detail={t("settings-mouse-acceleration-description")}
          checked={() => read("mouse.accel-profile") !== "flat"}
          onChange={(on) => change({ "mouse.accel-profile": on ? "default" : "flat" })}
        />
        {toggle("mouse.natural-scroll", "settings-mouse-natural-scrolling", {
          detail: t("settings-mouse-natural-scrolling-description"),
        })}
      </Group>
    </Section>
  );
}

function TouchpadOptions() {
  const enabled = () => read("touchpad.send-events") !== "disabled";

  return (
    <Section title={t("settings-mouse-touchpad")}>
      <Group>
        <SwitchRow
          label={t("settings-mouse-touchpad-use")}
          checked={enabled}
          onChange={(on) => change({ "touchpad.send-events": on ? "enabled" : "disabled" })}
        />
        {() =>
          enabled() && (
            <>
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
              {toggle("touchpad.tap-to-click", "settings-mouse-touchpad-tap")}
              {toggle("touchpad.natural-scroll", "settings-mouse-natural-scrolling")}
              {toggle("touchpad.disable-while-typing", "settings-mouse-touchpad-disable-typing")}
              <SelectRow
                label={t("settings-mouse-touchpad-scroll-with")}
                current={() =>
                  read<boolean>("touchpad.edge-scrolling-enabled") && !read("touchpad.two-finger-scrolling-enabled")
                }
                options={[
                  [false, t("settings-mouse-touchpad-two-fingers")],
                  [true, t("settings-mouse-touchpad-scroll-edge")],
                ]}
                choose={(edge) =>
                  change({ "touchpad.edge-scrolling-enabled": edge, "touchpad.two-finger-scrolling-enabled": !edge })
                }
              />
              <SelectRow
                label={t("settings-mouse-touchpad-secondary-click")}
                current={() => read("touchpad.click-method") === "areas"}
                options={[
                  [false, t("settings-mouse-touchpad-two-fingers")],
                  [true, t("settings-mouse-touchpad-click-corner")],
                ]}
                choose={(corner) => change({ "touchpad.click-method": corner ? "areas" : "fingers" })}
              />
            </>
          )
        }
      </Group>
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
