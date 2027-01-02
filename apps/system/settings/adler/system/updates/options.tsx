import { feed } from "@lantharos/adler/shell";
import { Button, bytes, NavTile, Section, SelectTile, t, Tiles, ToggleTile } from "@lantharos/kontur";
import type { ChannelChoice, Offer, StableRelease, UpdatePolicy } from "./types";
import { ManagedTile } from "../../shared/managed";
import { computer } from "../../shared/system";
import { policy as decided } from "../../shell/visibility";
import { busy, channelName, other, run } from "./state";
import { ask } from "./status";

const stable = feed<StableRelease | null>("updates.stable");
const variant = feed<Offer | null>("updates.variant");
const schedules = ["daily", "weekly", "never"] as const;

export function Preferences({ policy }: { policy: UpdatePolicy }) {
  const rules = decided()!.updates;
  const { schedule, download } = policy;
  const look = t("settings-updates-look");
  const background = t("settings-updates-background");
  const save = (next: Partial<UpdatePolicy>) => run("schedule", { policy: { ...policy, ...next } });
  const locked = () => computer().preview || !!busy();
  const name = (value: string) => t("settings-updates-schedule-" + value);
  return (
    <Section title={t("settings-page-update-settings")}>
      <Tiles fill>
        {rules.schedule !== null ? (
          <ManagedTile icon="calendar" label={look} value={name(schedule)} />
        ) : (
          <SelectTile
            icon="calendar"
            label={look}
            value={() => schedule}
            options={schedules.map((value) => [value, name(value)] as const)}
            onChange={(next) => save({ schedule: next })}
            disabled={locked}
          />
        )}
        {schedule !== "never" && (
          <ToggleTile
            icon="download"
            label={background}
            detail={rules.download !== null && t("ui-row-managed")}
            checked={() => download}
            onChange={(next) => save({ download: next })}
            disabled={() => rules.download !== null || locked()}
          />
        )}
      </Tiles>
    </Section>
  );
}

export function ChannelSetting({ choice }: { choice: ChannelChoice }) {
  const rules = decided()!.updates;
  const managed = rules.channel !== null || rules.image !== null;
  const { chosen, waiting } = choice;
  const channel = other[chosen];
  const needsStable = !waiting && channel === "stable";
  const detail = () => {
    if (waiting) return t("settings-updates-channel-waiting-" + chosen);
    if (needsStable && stable() === "notYet") return t("settings-updates-channel-stable-none");
    if (needsStable && stable() === "unknown") return t("settings-updates-channel-stable-unknown");
    return t("settings-updates-channel-" + chosen + "-description");
  };
  const change = () => {
    const key = waiting ? "settings-updates-stay-" + channel : "settings-updates-" + channel + "-confirm";
    ask({
      title: t(key + "-title"),
      detail: t(key + "-body"),
      action: t(key),
      run: () => run("channel", { channel, waiting }),
    });
  };
  const name = channelName(choice);
  return (
    <Section title={t("settings-updates-channel")}>
      <NavTile
        icon="git-branch"
        label={name}
        detail={managed ? t("ui-row-managed") : detail}
        trailing={() =>
          !managed &&
          !computer().preview &&
          !(needsStable && stable() === "notYet") && (
            <Button
              label={t("settings-updates-switch")}
              busy={() => busy() === "channel"}
              disabled={() => !!busy() || (needsStable && stable() !== "released")}
              onClick={change}
            />
          )
        }
      />
    </Section>
  );
}

/** Offers the other graphics driver when this computer’s hardware asks for it. */
export function GraphicsSetting() {
  return () => {
    const offer = variant();
    if (!offer) return null;
    const title = t("settings-updates-variant-" + offer.to);
    const reason = t("settings-updates-variant-" + offer.to + "-reason");
    const detail = offer.size
      ? reason + " · " + t("settings-updates-download-size", { size: bytes(offer.size) })
      : reason;
    const change = () =>
      ask({
        title,
        detail,
        action: t("settings-updates-switch"),
        run: () => run("switch", { variant: offer.to }),
      });
    return (
      <NavTile
        icon="microchip"
        label={title}
        detail={detail}
        trailing={
          !computer().preview && (
            <Button
              label={t("settings-updates-switch")}
              busy={() => busy() === "switch"}
              disabled={() => !!busy()}
              onClick={change}
            />
          )
        }
      />
    );
  };
}
