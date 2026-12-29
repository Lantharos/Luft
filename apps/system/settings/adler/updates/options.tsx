import { feed, type Child } from "@lantharos/adler";
import { Button, colors, Icon, Switch, t } from "@luft/porcelain";
import type { Channel, ChannelChoice, Offer, StableRelease, UpdatePolicy } from "../../src/lib/bindings";
import { heading, row } from "../controls";
import { computer, info, picker } from "../sections/shared";
import { busy, confirm, ProgressLine, run, size, Stop } from "./activity";

const stable = feed<StableRelease | null>("updates.stable");
const variant = feed<Offer | null>("updates.variant");
const other: Record<Channel, Channel> = { stable: "nightly", nightly: "stable" };
export const channelName = (choice: ChannelChoice) =>
  t("settings-updates-channel-" + (choice.waiting ? other[choice.chosen] : choice.chosen));

export interface Managed {
  channel: boolean;
  schedule: boolean;
  download: boolean;
}

function ManagedLabel() {
  return (
    <view class="items-center gap-2 text-muted text-sm">
      <Icon name="lock" color={colors.muted} size={14} />
      <view>{t("ui-row-managed")}</view>
    </view>
  );
}

function option(title: string, description: Child, action: Child) {
  return (
    <view class="py-3 items-center gap-4">
      <view class="grow min-w-0 flex-col gap-1">
        <view class="font-medium">{title}</view>
        <view class="text-muted text-sm">{description}</view>
      </view>
      {action}
    </view>
  );
}

export function ChannelSetting({ choice, managed }: { choice: ChannelChoice; managed: boolean }) {
  const { chosen, waiting } = choice;
  const channel = other[chosen];
  const needsStable = !waiting && channel === "stable";
  const description = () => {
    if (waiting) return t("settings-updates-channel-waiting-" + chosen);
    if (needsStable && stable() === "notYet") return t("settings-updates-channel-stable-none");
    if (needsStable && stable() === "unknown") return t("settings-updates-channel-stable-unknown");
    return t("settings-updates-channel-" + chosen + "-description");
  };
  const ask = () => {
    const key = waiting ? "settings-updates-stay-" + channel : "settings-updates-" + channel + "-confirm";
    confirm(t(key + "-title"), t(key + "-body"), key, () => run("channel", { channel, waiting }));
  };
  const action = () => {
    if (managed) return <ManagedLabel />;
    if (computer().preview) return null;
    if (busy() === "channel") return <Stop />;
    if (needsStable && stable() === "notYet") return null;
    return (
      <Button
        label={t("settings-updates-switch")}
        disabled={() => !!busy() || (needsStable && stable() !== "released")}
        onClick={ask}
      />
    );
  };
  return (
    <>
      {heading("settings-updates-channel")}
      {option(channelName(choice), description, action)}
      {() => busy() === "channel" && <ProgressLine />}
    </>
  );
}

export function GraphicsSetting() {
  return () => {
    const offer = variant();
    if (!offer) return null;
    const title = t("settings-updates-variant-" + offer.to);
    const reason = t("settings-updates-variant-" + offer.to + "-reason");
    const description = offer.size ? reason + " · " + t("settings-updates-download-size", { size: size(offer.size) }) : reason;
    const ask = () => confirm(title, description, "settings-updates-switch", () => run("switch", { variant: offer.to }));
    return (
      <>
        {option(title, description, () =>
          computer().preview ? null : busy() === "switch" ? (
            <Stop />
          ) : (
            <Button label={t("settings-updates-switch")} disabled={() => !!busy()} onClick={ask} />
          ),
        )}
        {() => busy() === "switch" && <ProgressLine />}
      </>
    );
  };
}

export function Preferences({ policy, managed }: { policy: UpdatePolicy; managed: Managed }) {
  const { schedule, download } = policy;
  const preview = computer().preview;
  const current = t("settings-updates-schedule-" + schedule);
  const automatic = t(download ? "settings-sound-system-on" : "settings-sound-system-off");
  return (
    <>
      {heading("settings-page-update-settings")}
      {() =>
        managed.schedule
          ? option(t("settings-updates-look"), current, <ManagedLabel />)
          : preview || busy()
            ? info("settings-updates-look", current)
            : picker(
                t("settings-updates-look"),
                ["daily", "weekly", "never"].map((id) => ({ id, label: t("settings-updates-schedule-" + id) })),
                () => schedule,
                (value) => run("schedule", { policy: { ...policy, schedule: value } }),
              )
      }
      {() =>
        schedule !== "never" &&
        (managed.download
          ? option(t("settings-updates-background"), automatic, <ManagedLabel />)
          : preview || busy()
            ? info("settings-updates-background", automatic)
            : row(
                t("settings-updates-background"),
                <Switch
                  label={t("settings-updates-background")}
                  checked={download}
                  onChange={(download) => run("schedule", { policy: { ...policy, download } })}
                />,
              ))
      }
    </>
  );
}
