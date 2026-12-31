import { createMemo, feed, post } from "@lantharos/adler";
import { bytes, t } from "@luft/kontur";
import type {
  Channel,
  ChannelChoice,
  ImageOverview,
  Progress,
  Status,
  UpdateKind,
  UpdatePolicy,
  Variant,
} from "../shared/types";
import { ago } from "../shared/time";
import { versionName } from "../system/about";
import { allowedPath } from "../shell/visibility";

export interface Image extends Pick<ImageOverview, "available" | "channel"> {
  status: Status;
  checked: number | null;
  apps: number | null;
  policy: UpdatePolicy | null;
}

export interface Firmware {
  id: string;
  name: string;
  version: string;
  current: string | null;
  size: number;
  restart: boolean;
}

export const image = feed<Image | null>("updates.system");
export const devices = feed<Firmware[] | null>("updates.firmware");
export const busy = feed<UpdateKind | "restart" | "schedule" | null>("updates.busy");
const problem = feed<string | null>("updates.problem");
const target = feed<Variant | Channel>("updates.target");
const progress = feed<Progress | null>("updates.progress");

export const run = (action: UpdateKind | "cancel" | "restart" | "schedule", params: object = {}) =>
  post("settings.updates", { action, ...params });

export const fraction = () => progress()?.fraction ?? null;

/** Something is on its way that can still be stopped. */
export function stoppable() {
  const action = busy();
  return (
    (action === "download" || action === "channel" || action === "switch") && progress()?.stage !== "installing"
  );
}

/** What is changing on this computer right now. */
export const work = createMemo(() => {
  const action = busy();
  if (action === "firmware") return t("settings-updates-firmware-installing");
  if (action === "rollback") return t("settings-updates-rolling-back");
  if (action !== "download" && action !== "channel" && action !== "switch") return null;
  if (progress()?.stage === "installing") return t("settings-updates-building");
  if (action === "channel")
    return t(target() === "stable" ? "settings-updates-moving-stable" : "settings-updates-moving-nightly");
  if (action === "switch")
    return t(target() === "nvidia" ? "settings-updates-switching-nvidia" : "settings-updates-switching-standard");
  return t("settings-updates-downloading");
});

/** The version a restart starts, unless there’s a newer one to download first. */
export const ready = ({ available, status: { staged } }: Image) => (!available || available.needsKey ? staged : null);

/** What a restart finishes. */
export const pending = (data: Image) => data.status.returning || data.status.switching || ready(data);

export function summary(data: Image) {
  const { available, checked, status } = data;
  const { returning, switching } = status;
  const staged = ready(data);
  const versioned = (id: string, version: string | null, without: string) =>
    version ? t("settings-updates-" + id, { version: versionName(version) }) : t("settings-updates-" + without);
  if (returning) return versioned("returning", returning.version, "returning-unversioned");
  if (switching) return t(switching === "nvidia" ? "settings-updates-nvidia-ready" : "settings-updates-standard-ready");
  if (staged) return versioned("version-staged", staged.version, "version-staged-new");
  if (available) return versioned("version-available", available.version, "version-available-new");
  return t(checked ? "settings-updates-up-to-date" : "settings-updates-never-checked");
}

/** What went wrong last, or what else there is to know. */
export function detail(data: Image) {
  const wrong = problem();
  if (wrong != null) return wrong || t("settings-updates-failed");
  if (work() || pending(data)) return undefined;
  const { available, checked } = data;
  if (available?.needsKey) return t("settings-updates-needs-key");
  if (available)
    return [
      available.size && t("settings-updates-download-size", { size: bytes(available.size) }),
      available.released && t("settings-updates-released", { when: ago(available.released) }),
    ]
      .filter(Boolean)
      .join(" · ");
  return checked ? t("settings-updates-last-checked", { when: ago(checked) }) : undefined;
}

export const channelName = ({ chosen, waiting }: ChannelChoice) =>
  t("settings-updates-channel-" + (waiting ? other[chosen] : chosen));
export const other: Record<Channel, Channel> = { stable: "nightly", nightly: "stable" };

export function appUpdates() {
  const count = image()?.apps;
  return count == null ? "" : t("settings-updates-apps-count", { count });
}

export function updateSchedule() {
  const data = image();
  if (!data || !allowedPath("system/update-settings")) return "";
  const count = devices()?.length;
  if (count) return t("settings-system-firmware-count", { count });
  const { policy, channel } = data;
  return [policy && t("settings-updates-schedule-" + policy.schedule), channel && channelName(channel)]
    .filter(Boolean)
    .join(" · ");
}
