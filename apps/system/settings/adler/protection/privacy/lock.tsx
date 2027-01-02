import { Icon, localized, NavTile, Section, Select, t, Tiles } from "@lantharos/kontur";
import { policy } from "../../commands";
import { duration } from "../../devices/power/duration";
import { toggleTile } from "../../shared/controls";
import { ManagedTile } from "../../shared/managed";
import { change, read } from "../../shared/settings";

const DELAYS = [0, 30, 60, 120, 180, 300, 1800, 3600];
const second = localized(
  (formats) => new Intl.NumberFormat(formats, { style: "unit", unit: "second", unitDisplay: "long" }),
);

function wait(seconds: number) {
  if (!seconds) return t("settings-privacy-lock-immediately");
  return seconds < 60 ? second().format(seconds) : duration(seconds);
}

/** When the screen locks, and what it shows then. */
export function ScreenLock({ openPower }: { openPower?: () => void }) {
  const delay = () => read("screensaver.lock-delay");
  const off = () => {
    const idle = read("session.idle-delay");
    return idle ? duration(idle) : t("settings-privacy-screen-off-never");
  };
  const rules = () => policy()["screen-lock"];
  const after = () =>
    rules()["lock-after"] !== null ? (
      <view class="items-center gap-1.5 text-body text-muted">
        <Icon name="lock" size={12} />
        {wait(delay())}
      </view>
    ) : (
      <Select
        label={t("settings-privacy-lock-after")}
        value={delay}
        options={[...new Set([...DELAYS, delay()])].sort((a, b) => a - b).map((v) => [v, wait(v)] as const)}
        onChange={(next) => change({ "screensaver.lock-delay": next })}
      />
    );
  return (
    <Section title={t("settings-privacy-screen-lock")}>
      {() => (
        <Tiles fill narrowest={300}>
          <NavTile
            icon="weather-clear-night"
            label={t("settings-privacy-screen-off")}
            value={off}
            onClick={openPower}
          />
          {rules().enabled && rules()["lock-after"] !== null ? (
            <ManagedTile icon="lock" label={t("settings-privacy-lock-when-off")} value={() => wait(delay())} />
          ) : (
            toggleTile("screensaver.lock-enabled", "settings-privacy-lock-when-off", "lock", {
              extra: rules().enabled === false ? undefined : after,
              managed: rules().enabled !== null,
            })
          )}
          {toggleTile("notifications.show-in-lock-screen", "settings-lock-show-notifications", "bell")}
          {read("notifications.show-in-lock-screen") &&
            toggleTile("luft.lock-screen-content", "settings-lock-show-content", "messages-square")}
        </Tiles>
      )}
    </Section>
  );
}
