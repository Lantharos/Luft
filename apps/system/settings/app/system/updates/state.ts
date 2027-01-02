import { createMemo } from "@lantharos/adler";
import { ago, bytes, t } from "@lantharos/kontur";
import {
  firmware,
  systemUpdates,
  updateProblem,
  updateProgress,
  updateWork,
  type Channel,
  type ChannelChoice,
  type Release,
  type SystemUpdates,
} from "../../commands";
import { allowedPath } from "../../shell/visibility";
import { versionName } from "../computer/about";

/** The kind of work going on. */
export const busy = () => updateWork()?.kind;
export const fraction = () => updateProgress()?.fraction ?? null;
const installing = () => updateProgress()?.stage === "installing";

/** Something is on its way that can still be stopped. */
export const stoppable = () => ["download", "channel", "switch"].includes(busy() ?? "") && !installing();

/** What is changing on this computer right now. */
export const work = createMemo(() => {
  const doing = updateWork();
  if (!doing || doing.kind === "check") return null;
  if (doing.kind === "firmware") return t("settings-updates-firmware-installing");
  if (doing.kind === "rollback") return t("settings-updates-rolling-back");
  if (installing()) return t("settings-updates-building");
  if (doing.kind === "channel") return t(`settings-updates-moving-${doing.to}`);
  if (doing.kind === "switch") return t(`settings-updates-switching-${doing.to}`);
  return t("settings-updates-downloading");
});

/** The version a restart starts, unless there’s a newer one to download first. */
export const ready = ({ available, status: { staged } }: SystemUpdates) =>
  !available || available.needsKey ? staged : null;

/** What a restart finishes. */
export const pending = (data: SystemUpdates) => data.status.returning || data.status.switching || ready(data);

const versioned = (state: "staged" | "available", { version }: Release) =>
  version
    ? t(`settings-updates-version-${state}`, { version: versionName(version) })
    : t(`settings-updates-version-${state}-new`);

export function summary(data: SystemUpdates) {
  const { available, checked, status } = data;
  const { returning, switching } = status;
  const staged = ready(data);
  if (returning)
    return returning.version
      ? t("settings-updates-returning", { version: versionName(returning.version) })
      : t("settings-updates-returning-unversioned");
  if (switching) return t(`settings-updates-${switching}-ready`);
  if (staged) return versioned("staged", staged);
  if (available) return versioned("available", available);
  return t(checked ? "settings-updates-up-to-date" : "settings-updates-never-checked");
}

/** What went wrong last, or what else there is to know. */
export function detail(data: SystemUpdates) {
  const wrong = updateProblem();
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
  t(`settings-updates-channel-${waiting ? other[chosen] : chosen}`);
export const other: Record<Channel, Channel> = { stable: "nightly", nightly: "stable" };

export function appUpdates() {
  const count = systemUpdates()?.apps;
  return count == null ? "" : t("settings-updates-apps-count", { count });
}

export function updateSchedule() {
  const data = systemUpdates();
  if (!data || !allowedPath("system/update-settings")) return "";
  const count = firmware()?.length;
  if (count) return t("settings-system-firmware-count", { count });
  const { policy, channel } = data;
  return [policy && t(`settings-updates-schedule-${policy.schedule}`), channel && channelName(channel)]
    .filter(Boolean)
    .join(" · ");
}
