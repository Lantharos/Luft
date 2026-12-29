import { feed } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, Scroll, Spinner, t, language } from "@luft/porcelain";
import { heading, row } from "../controls";
import { empty, computer, Feature, info, jump, setDialog } from "../sections/shared";

import type { ImageOverview, Release, Status, UpdatePolicy } from "../../src/lib/bindings";
import { busy, confirm, description, ProgressBar, ProgressLine, run, size, Stop, transferring } from "./activity";
import { ChannelSetting, channelName, GraphicsSetting, Preferences, type Managed } from "./options";

interface Image extends Pick<ImageOverview, "available" | "channel"> {
  status: Status;
  checked: number | null;
  apps: number | null;
  policy: UpdatePolicy | null;
  managed: Managed;
}
interface Firmware {
  id: string;
  name: string;
  version: string;
  current: string | null;
  size: number;
  restart: boolean;
}

const devices = feed<Firmware[] | null>("updates.firmware");
const image = feed<Image | null>("updates.system");
const problem = feed<string | null>("updates.problem");

function summary(data: Image) {
  const {
    available,
    status: { staged, returning, switching },
  } = data;
  if (returning)
    return returning.version
      ? t("settings-updates-returning", { version: returning.version })
      : t("settings-updates-returning-unversioned");
  if (switching) return t(switching === "nvidia" ? "settings-updates-nvidia-ready" : "settings-updates-standard-ready");
  if (staged)
    return staged.version
      ? t("settings-updates-version-staged", { version: staged.version })
      : t("settings-updates-version-staged-new");
  if (available)
    return available.version
      ? t("settings-updates-version-available", { version: available.version })
      : t("settings-updates-version-available-new");
  return t(data.checked ? "settings-updates-up-to-date" : "settings-updates-never-checked");
}
function notes(release: Release) {
  if (!release.notes?.length) return;
  const title = release.version
    ? t("settings-updates-notes-title", { version: release.version })
    : t("settings-updates-notes-title-new");
  return jump(t("settings-updates-see-new"), () =>
    setDialog(() => () => (
      <Dialog title={title} onClose={() => setDialog(null)}>
        <view class="flex-col h-[355px] min-h-0">
          <Scroll>
            {release.notes!.map((section) => (
              <view class="flex-col mb-3 gap-2">
                <view class="font-semibold">{section.title}</view>
                {section.changes.map((text) => (
                  <view class="text-sm text-muted">{text}</view>
                ))}
              </view>
            ))}
          </Scroll>
        </view>
      </Dialog>
    )),
  );
}
function updateActions(data: Image, primary = true) {
  const { status, available } = data;
  const pending = status.returning || status.staged;
  const preview = computer().preview;
  return () => {
    if (preview) return null;
    if (transferring()) return busy() === "download" || !primary ? <Stop /> : null;
    if (pending)
      return (
        <Button
          primary
          label={t("settings-updates-restart")}
          busy={busy() === "restart"}
          disabled={() => !!busy()}
          onClick={() =>
            confirm(t("settings-restart"), t("settings-restart-description"), "settings-updates-restart", () => run("restart"))
          }
        />
      );
    if (available)
      return (
        <Button primary label={t("settings-updates-download")} disabled={() => !!busy()} onClick={() => run("download")} />
      );
    return (
      <Button
        primary={primary}
        label={t(busy() === "check" ? "settings-updates-checking-button" : "settings-updates-check")}
        busy={busy() === "check"}
        disabled={() => !!busy()}
        onClick={() => run("check")}
      />
    );
  };
}
export function appUpdates() {
  const count = image()?.apps;
  return count == null ? "" : t("settings-updates-apps-count", { count });
}
function lastChecked(at: number) {
  const delta = at - Date.now() / 1000;
  const unit = Math.abs(delta) < 60 ? "second" : Math.abs(delta) < 3600 ? "minute" : Math.abs(delta) < 86400 ? "hour" : "day";
  const scale = { second: 1, minute: 60, hour: 3600, day: 86400 };
  const when =
    Math.abs(delta) < 45
      ? t("ui-time-just-now")
      : new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(Math.round(delta / scale[unit]), unit);
  return t("settings-updates-last-checked", { when });
}
export function updateSchedule() {
  const data = image();
  if (!data || computer().hidden.includes("system/update-settings")) return "";
  return [data.policy && t("settings-updates-schedule-" + data.policy.schedule), data.channel && channelName(data.channel)]
    .filter(Boolean)
    .join(" · ");
}

export function UpdateStatus() {
  return (
    <view class="grow w-0 p-6 gap-3 flex-col bg-raised" style={{ minWidth: 206 }}>
      {() => {
        const data = image();
        if (data === undefined) return <Spinner />;
        if (!data) return <view class="text-sm text-muted">{t("settings-updates-unavailable")}</view>;
        const pending = data.status.returning || data.status.staged;
        const icon = data.status.returning ? "rotate-ccw" : pending ? "refresh-cw" : data.available ? "download" : "check";
        return (
          <>
            <view
              class="size-11 rounded-full items-center justify-center"
              style={{ borderWidth: 2.5, borderColor: colors.selected }}
            >
              <Icon name={icon} size={20} color={icon === "check" ? colors.accent : colors.text} />
            </view>
            <view class="text-[17px] font-semibold">
              {() => (transferring() || busy() === "rollback" ? description() : summary(data))}
            </view>
            {() =>
              !busy() &&
              !problem() &&
              !pending &&
              data.checked && <view class="text-sm text-muted">{lastChecked(data.checked)}</view>
            }
            {() => transferring() && <ProgressBar />}
            {!!data.available?.size && (
              <view class="text-sm text-muted">{t("settings-updates-download-size", { size: size(data.available.size) })}</view>
            )}
            {() => problem() && <view class="text-sm text-muted">{problem()}</view>}
            <view class="grow" />
            <view class="items-center">{updateActions(data, false)}</view>
          </>
        );
      }}
    </view>
  );
}
function system(data: Image) {
  const { status, available, policy, channel } = data;
  const pending = status.returning || status.staged;
  const actions = updateActions(data);
  const preview = computer().preview;
  return (
    <>
      <Feature
        icon="download"
        title={summary(data)}
        description={available?.size ? t("settings-updates-download-size", { size: size(available.size) }) : computer().os}
      >
        {actions}
      </Feature>
      {() => busy() === "download" && <ProgressLine />}
      {notes(pending ?? available ?? status.current)}
      {status.current.version && info("settings-about-system", status.current.version)}
      {channel && <ChannelSetting choice={channel} managed={data.managed.channel} />}
      {!status.returning && !status.switching && <GraphicsSetting />}
      {policy && !computer().hidden.includes("system/update-settings") && (
        <Preferences policy={policy} managed={data.managed} />
      )}
      {!status.returning &&
        !status.switching &&
        status.previous &&
        !preview &&
        row(
          t("settings-updates-go-back-title"),
          <Button
            label={t("settings-updates-go-back")}
            disabled={() => !!busy()}
            busy={() => busy() === "rollback"}
            onClick={() =>
              confirm(
                t("settings-updates-go-back-title"),
                status.previous?.version
                  ? t("settings-updates-version", { version: status.previous.version })
                  : t("settings-updates-previous-unversioned"),
                "settings-updates-go-back",
                () => run("rollback"),
              )
            }
          />,
        )}
    </>
  );
}

function firmware(items: Firmware[]) {
  return (
    <>
      {heading("settings-updates-firmware")}
      {!items.length && <view class="py-4 text-sm text-muted">{t("settings-firmware-empty")}</view>}
      {items.map((item) => (
        <view class="py-2 gap-3 items-center">
          <view class="grow min-w-0 flex-col gap-1">
            <view class="font-semibold truncate">{item.name}</view>
            <view class="text-sm text-muted truncate">
              {[
                item.current ? item.current + " → " + item.version : item.version,
                item.size ? size(item.size) : null,
                item.restart ? t("settings-updates-firmware-restart") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </view>
          </view>
          <Button
            label={t("settings-updates-firmware-update")}
            disabled={() => !!busy()}
            onClick={() =>
              confirm(
                t("settings-firmware-confirm", { name: item.name }),
                t("settings-firmware-power"),
                "settings-updates-firmware-update",
                () => run("firmware", { id: item.id, version: item.version }),
              )
            }
          />
        </view>
      ))}
    </>
  );
}
export function Updates() {
  return (
    <>
      {() =>
        image() === undefined ? (
          <view class="h-20 items-center justify-center">
            <Spinner />
          </view>
        ) : image() ? (
          system(image()!)
        ) : (
          empty("download", "settings-updates-unavailable")
        )
      }
      {() => busy() === "firmware" && <ProgressLine />}
      {() => problem() != null && <view class="text-sm py-2">{problem() || t("settings-updates-failed")}</view>}
      {() => devices() && firmware(devices()!)}
    </>
  );
}
