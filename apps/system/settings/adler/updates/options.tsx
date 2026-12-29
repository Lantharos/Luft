import { feed, type Child } from "@lantharos/adler";
import { Button, colors, Icon, Switch, t } from "@luft/porcelain";
import type { Channel, ChannelChoice, Offer, StableRelease, UpdatePolicy } from "../../src/lib/bindings";
import { Group, heading } from "../controls";
import { computer } from "../sections/shared";
import { dropdown } from "../devices/dropdown";
import { caption } from "../sections/dashboard";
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
      <Group>{option(channelName(choice), description, action)}</Group>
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
    const description = offer.size
      ? reason + " · " + t("settings-updates-download-size", { size: size(offer.size) })
      : reason;
    const ask = () =>
      confirm(title, description, "settings-updates-switch", () => run("switch", { variant: offer.to }));
    return (
      <>
        <Group spaced>
          {option(title, description, () =>
            computer().preview ? null : busy() === "switch" ? (
              <Stop />
            ) : (
              <Button label={t("settings-updates-switch")} disabled={() => !!busy()} onClick={ask} />
            ),
          )}
        </Group>
        {() => busy() === "switch" && <ProgressLine />}
      </>
    );
  };
}

export function Preferences({ policy, managed }: { policy: UpdatePolicy; managed: Managed }) {
  const { schedule, download } = policy;
  const preview = computer().preview;
  const current = t("settings-updates-schedule-" + schedule);
  const label = t("settings-updates-background");
  const look = t("settings-updates-look");
  const locked = () => preview || !!busy();
  return (
    <>
      {heading("settings-page-update-settings")}
      <view class="flex-wrap gap-3">
        <view class="grow w-0 min-w-[212px] bg-raised rounded-[18px] p-4 flex-col gap-3">
          {caption("clock", look, false, managed.schedule && <ManagedLabel />)}
          {() =>
            managed.schedule || locked() ? (
              <view class="font-medium h-9 items-center">{current}</view>
            ) : (
              dropdown(
                look,
                ["daily", "weekly", "never"].map((id) => ({ id, label: t("settings-updates-schedule-" + id) })),
                () => schedule,
                (value) => run("schedule", { policy: { ...policy, schedule: value } }),
                true,
              )
            )
          }
        </view>
        {schedule !== "never" && (
          <view class="grow w-0 min-w-[212px] bg-raised rounded-[18px] p-4 flex-col gap-3">
            {caption("download", label, false, managed.download && <ManagedLabel />)}
            <view class="items-center h-9 justify-between gap-2">
              <view class="font-medium">{t(download ? "settings-sound-system-on" : "settings-sound-system-off")}</view>
              {() =>
                !managed.download &&
                !locked() && (
                  <Switch
                    label={label}
                    checked={download}
                    onChange={(download) => run("schedule", { policy: { ...policy, download } })}
                  />
                )
              }
            </view>
          </view>
        )}
      </view>
    </>
  );
}
