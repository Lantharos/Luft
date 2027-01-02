import { Icon, colors, t, type IconName } from "@lantharos/kontur";
import type { Entry, Opened } from "../commands.ts";
import { sensitiveAccess } from "../store/access.ts";
import { compare } from "./model.ts";

const WARNING = { light: "#af322d", dark: "#ff9992" };

export function line(icon: IconName, text: string, warning = false) {
  const color = warning ? WARNING : colors.muted;
  return (
    <view class="gap-2.5">
      <view class="pt-0.5">
        <Icon name={icon} size={16} color={color} />
      </view>
      <view class="min-w-0 grow text-body" style={{ color }}>
        {text}
      </view>
    </view>
  );
}

function packageFacts({ repository, repositoryError, verified }: Opened) {
  const source = repository?.described.sources.map((item) => item.name).join(", ");
  return [
    repository &&
      source &&
      line("refresh-cw", t(repository.added ? "install-from-source" : "install-adds-source", { source })),
    repositoryError && line("shield-alert", t("install-source-unusable"), true),
    !repository &&
      (verified ? line("shield-check", t("install-signed")) : line("shield-alert", t("install-unsigned"), true)),
    line("users", t("install-for-everyone")),
  ];
}

/** What decides whether someone wants the file. */
export function facts(file: Opened) {
  if (!file.runsHere) return line("cpu", t("install-wrong-computer"), true);
  const { kind, origin, unsandboxed, permissions } = file;
  const host = file.host ?? "";
  const personal = line("user", t("install-for-you"));
  const sandboxed =
    unsandboxed === null
      ? line("shield", t("install-sandboxed"))
      : line("shield-alert", t("install-asks-full-access"), true);
  const count = permissions ? sensitiveAccess(permissions) : 0;
  const unconfined = line("shield-alert", t("install-program-unsandboxed"), true);
  const inTerminal = !file.graphical && line("square-terminal", t("install-program-terminal"));
  switch (kind) {
    case "program":
      return [
        unconfined,
        origin
          ? line("globe", t("install-program-from", { host }))
          : line("circle-help", t("install-program-no-origin")),
        inTerminal,
      ];
    case "appFolder":
      return [unconfined, personal, line("refresh-cw", t("install-folder-replaces")), inTerminal];
    case "flatpakRepo":
      return line("globe", t("install-adds-flatpak-source", { host }));
    case "flatpakRef":
      return line("globe", t("install-installs-from", { host }));
    case "package":
      return packageFacts(file);
    case "deb":
      return line("box", t("install-ubuntu"));
    case "flatpakBundle":
      return [
        unsandboxed === null && count ? line("shield-alert", t("install-asks-more"), true) : sandboxed,
        line("refresh-cw", origin ? t("install-updates-from", { host }) : t("install-updates-by-file")),
      ];
    case "appImage":
      return [sandboxed, count > 0 && line("eye", t("install-sensitive", { count })), personal];
  }
}

/** How the file compares to the version that’s installed. */
export function installedVersion(file: Opened, record?: Entry) {
  if (!record && !file.installed) return null;
  const order = compare(file.version, record?.version);
  if (!order) return line("history", t(order === 0 ? "install-installed-same" : "install-installed"));
  return line(
    "history",
    t(order < 0 ? "install-installed-newer" : "install-installed-older", { version: record!.version! }),
  );
}
