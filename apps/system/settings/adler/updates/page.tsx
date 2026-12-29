import { feed, post } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, Scroll, Spinner, Switch, language, t } from "@luft/porcelain";
import { heading, row } from "../controls";
import { empty, computer, Feature, info, jump, picker, setDialog } from "../sections/shared";

interface Release {
  version: string | null;
  notes: { title: string; changes: string[] }[] | null;
}
interface Image {
  status: { current: Release; previous: Release | null; staged: Release | null; returning: Release | null };
  checked: number | null;
  apps: number | null;
  available: (Release & { size: number }) | null;
  channel: { chosen: string; waiting: boolean } | null;
  policy: { schedule: string; download: boolean } | null;
}
interface Firmware {
  id: string;
  name: string;
  version: string;
  current: string | null;
  size: number;
  restart: boolean;
}

const run = (action: string, params: object = {}) => post("settings.updates", { action, ...params });
const busy = feed<string | null>("updates.busy");
const progress = feed<{ stage: string; fraction: number | null } | null>("updates.progress");
const devices = feed<Firmware[] | null>("updates.firmware");
const image = feed<Image | null>("updates.system");
const problem = feed<string | null>("updates.problem");
const size = (bytes: number) =>
  new Intl.NumberFormat(undefined, {
    style: "unit",
    unit: bytes >= 1e9 ? "gigabyte" : "megabyte",
    maximumFractionDigits: 1,
  }).format(bytes / (bytes >= 1e9 ? 1e9 : 1e6));

function confirm(title: string, description: string, action: string, perform: () => void) {
  const close = () => setDialog(null);
  setDialog(() => () => (
    <Dialog
      title={title}
      onClose={close}
      actions={
        <Button
          primary
          label={t(action)}
          disabled={() => !!busy()}
          onClick={() => {
            close();
            perform();
          }}
        />
      }
    >
      <view class="text-sm text-muted">{description}</view>
    </Dialog>
  ));
}
function summary(data: Image) {
  const {
    available,
    status: { staged, returning },
  } = data;
  if (returning)
    return returning.version
      ? t("settings-updates-returning", { version: returning.version })
      : t("settings-updates-returning-unversioned");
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
    if (busy() === "download") return <Button label={t("settings-updates-stop")} onClick={() => run("cancel")} />;
    if (pending)
      return (
        <Button
          primary
          label={t("settings-updates-restart")}
          busy={busy() === "restart"}
          disabled={() => !!busy()}
          onClick={() =>
            confirm(t("settings-adler-restart"), t("settings-adler-restart-description"), "settings-updates-restart", () =>
              run("restart"),
            )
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
  const policy = image()?.policy;
  return policy && !computer().hidden.includes("system/update-settings")
    ? t("settings-updates-schedule-" + policy.schedule)
    : "";
}
function downloading() {
  return t(progress()?.stage === "installing" ? "settings-updates-building" : "settings-updates-downloading");
}

function progressBar() {
  return (
    <view class="h-2 bg-recess rounded-full overflow-hidden">
      <view
        class="rounded-full"
        style={() => ({ background: colors.accent, width: `${Math.round(100 * (progress()?.fraction ?? 0))}%` })}
      />
    </view>
  );
}
export function UpdateStatus() {
  return (
    <view class="grow w-0 p-6 gap-3 flex-col bg-raised" style={{ minWidth: 206 }}>
      {() => {
        const data = image();
        if (data === undefined) return <Spinner />;
        if (!data) return <view class="text-sm text-muted">{t("settings-adler-updates-unavailable")}</view>;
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
            <view class="text-[17px] font-semibold">{() => (busy() === "download" ? downloading() : summary(data))}</view>
            {() =>
              !busy() &&
              !problem() &&
              !pending &&
              data.checked && <view class="text-sm text-muted">{lastChecked(data.checked)}</view>
            }
            {() => busy() === "download" && progressBar()}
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
      {notes(pending ?? available ?? status.current)}
      {status.current.version && info("settings-about-system", status.current.version)}
      {channel && info("settings-updates-channel", t("settings-updates-channel-" + channel.chosen))}
      {policy && !computer().hidden.includes("system/update-settings") && (
        <>
          {heading("settings-page-update-settings")}
          {preview || busy()
            ? info("settings-updates-look", t("settings-updates-schedule-" + policy.schedule))
            : picker(
                t("settings-updates-look"),
                ["daily", "weekly", "never"].map((id) => ({ id, label: t("settings-updates-schedule-" + id) })),
                () => policy.schedule,
                (schedule) => run("schedule", { policy: { ...policy, schedule } }),
              )}
          {policy.schedule !== "never" &&
            !preview &&
            !busy() &&
            row(
              t("settings-updates-background"),
              <Switch
                label={t("settings-updates-background")}
                checked={policy.download}
                onChange={(download) => run("schedule", { policy: { ...policy, download } })}
              />,
            )}
        </>
      )}
      {!pending &&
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
      {!items.length && <view class="py-4 text-sm text-muted">{t("settings-adler-firmware-empty")}</view>}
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
                t("settings-adler-firmware-confirm", { name: item.name }),
                t("settings-adler-firmware-power"),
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
          empty("download", "settings-adler-updates-unavailable")
        )
      }
      {() =>
        busy() &&
        (busy() === "download" || busy() === "firmware") && (
          <view class="h-12 items-center gap-3">
            <Spinner />
            <view>{busy() === "firmware" ? t("settings-updates-firmware-installing") : downloading()}</view>
            <view class="grow flex-col">{progressBar()}</view>
          </view>
        )
      }
      {() => problem() != null && <view class="text-sm py-2">{problem() || t("settings-adler-updates-failed")}</view>}
      {() => devices() && firmware(devices()!)}
    </>
  );
}
