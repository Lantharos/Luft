import { formats, Group, LinkRow, Section, SelectRow, t, ValueRow } from "@luft/kontur";
import { change, read, toggle } from "../shared/controls";
import { duration } from "../power/duration";

const DELAYS = [0, 30, 60, 120, 180, 300, 1800, 3600];
const second = new Intl.NumberFormat(formats, { style: "unit", unit: "second", unitDisplay: "long" });

function wait(seconds: number) {
  if (!seconds) return t("settings-privacy-lock-immediately");
  return seconds < 60 ? second.format(seconds) : duration(seconds);
}

/** When the screen locks, and what it shows then. */
export function ScreenLock({ openPower }: { openPower?: () => void }) {
  const delay = () => read<number>("screensaver.lock-delay");
  const off = {
    label: t("settings-privacy-screen-off"),
    value: () => {
      const idle = read<number>("session.idle-delay");
      return idle ? duration(idle) : t("settings-privacy-screen-off-never");
    },
  };
  return (
    <Section title={t("settings-privacy-screen-lock")}>
      <Group>
        {openPower ? <LinkRow {...off} onClick={openPower} /> : <ValueRow {...off} />}
        {toggle("screensaver.lock-enabled", "settings-privacy-lock-when-off")}
        {() =>
          read("screensaver.lock-enabled") && (
            <SelectRow
              label={t("settings-privacy-lock-after")}
              current={delay}
              options={[...new Set([...DELAYS, delay()])].sort((a, b) => a - b).map((v) => [v, wait(v)] as const)}
              choose={(next) => change({ "screensaver.lock-delay": next })}
            />
          )
        }
        {toggle("notifications.show-in-lock-screen", "settings-lock-show-notifications")}
        {() =>
          read("notifications.show-in-lock-screen") && toggle("luft.lock-screen-content", "settings-lock-show-content")
        }
      </Group>
    </Section>
  );
}
