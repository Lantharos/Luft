import { Button, t } from "@lantharos/kontur";
import type { ReleaseChannel, ReleaseSummary } from "../../commands.ts";
import { channelName } from "../../store/channels.ts";
import { day } from "../../store/data.ts";
import { Heading, Line } from "../dashboard.tsx";
import { releaseDate, rolloutText } from "../release/release.tsx";

interface Listed {
  releases: ReleaseSummary[];
  channels: ReleaseChannel[];
  show: (release: ReleaseSummary) => void;
}

/** The newest release people get from each channel. */
export function newest(releases: ReleaseSummary[]) {
  const latest = new Map<string, ReleaseSummary>();
  for (const release of releases) {
    if (!latest.has(release.channel) && ["live", "rolling-out"].includes(release.status))
      latest.set(release.channel, release);
  }
  return latest;
}

const Status = ({ release }: { release: ReleaseSummary }) => (
  <view class="text-body text-muted">{t(`developer-status-${release.status}`)}</view>
);

interface ReleasesProps extends Listed {
  chosen?: string;
  choose: (channel?: string) => void;
}

/** Every release, or those of the chosen channel. */
export function Releases({ releases, channels, show, chosen, choose }: ReleasesProps) {
  const filter = channels.find(({ name }) => name === chosen)?.name;
  const shown = filter ? releases.filter(({ channel }) => channel === filter) : releases;
  return (
    <>
      {channels.length > 1 && (
        <view class="flex-wrap gap-2">
          <Button label={t("developer-releases-every-channel")} primary={!filter} onClick={() => choose()} />
          {channels.map(({ name }) => (
            <Button label={channelName(name)} primary={filter === name} onClick={() => choose(name)} />
          ))}
        </view>
      )}
      {shown.length ? (
        <view class="flex-col rounded-group bg-raised p-1">
          {shown.map((release) => (
            <Line
              title={release.version}
              detail={t("developer-releases-facts", {
                channel: channelName(release.channel),
                date: day(release.created_at),
                promoted: release.promoted_from ? "yes" : "no",
              })}
              onClick={() => show(release)}
            >
              <Status release={release} />
            </Line>
          ))}
        </view>
      ) : (
        <view class="text-body text-muted">{t("developer-releases-empty")}</view>
      )}
    </>
  );
}

/** The newest release of all. */
export function Latest({ release, show }: { release: ReleaseSummary; show: Listed["show"] }) {
  const { version, channel } = release;
  return (
    <view class="flex-col gap-2">
      <Heading title={t("developer-overview-latest")} />
      <view class="flex-col bg-raised rounded-group p-1">
        <Line
          title={t("developer-overview-latest-on", { version, channel: channelName(channel) })}
          detail={releaseDate(release)}
          onClick={() => show(release)}
        >
          <Status release={release} />
        </Line>
      </view>
    </view>
  );
}

const rules = ({ gradual, keep, ended_into: ended }: ReleaseChannel) =>
  t("developer-channels-facts", {
    gradual: gradual ? "yes" : "no",
    keep: keep ?? 0,
    ended: ended ? "yes" : "no",
    endedInto: ended ? channelName(ended) : "",
  });

/** What each channel offers, with how it works if asked for. */
export function Channels({ releases, channels, show, detailed }: Listed & { detailed: boolean }) {
  const latest = newest(releases);
  const standing = ({ name, ended_into: ended }: ReleaseChannel) => {
    if (ended) return t("developer-overview-channel-ended", { channel: channelName(ended) });
    const live = latest.get(name);
    return live
      ? t("developer-overview-channel-live", { version: live.version, rollout: rolloutText(live) })
      : t("developer-nothing-yet");
  };
  return (
    <view class="flex-col bg-raised rounded-group p-1">
      {channels.map((channel) => {
        const live = latest.get(channel.name);
        return (
          <Line
            title={channelName(channel.name)}
            detail={[channel.invite_only && t("developer-invite-only"), detailed && rules(channel)]
              .filter(Boolean)
              .join(" · ")}
            onClick={live && (() => show(live))}
          >
            <view class="text-body text-muted">{standing(channel)}</view>
          </Line>
        );
      })}
    </view>
  );
}
