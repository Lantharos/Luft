import { createEffect, createMemo, createSignal, feed, open } from "@lantharos/adler";
import { Button, Dialog, IconButton, Scroll, Switch, language, t } from "@luft/porcelain";
import type { AppAccess, PluggedDrive, SandboxDevice, SandboxSwitch, Switchable } from "../../src/lib/bindings";
import { close, run } from "../connections/common";
import { computer, setDialog } from "../sections/shared";
import { permissionRow } from "./row";
import { DrivePicker, Places } from "./places";

export const grants = feed<AppAccess[] | null>("settings.grants");
const switches: Switchable[] = ["location", "camera", "clipboard"];
const sandbox: SandboxSwitch[] = ["microphone", "camera", "downloads", "internet", "x11"];
const devices: SandboxDevice[] = ["usb", "serial"];
const list = new Intl.ListFormat(language);

export function summary(app: AppAccess) {
  if (app.fullAccess) return t("settings-apps-full-access");
  const granted = switches.filter((kind) => app[kind]).map((kind) => t("settings-apps-" + kind));
  if (app.microphone) granted.push(t("settings-apps-microphone"));
  if (app.passwords?.allowed) granted.push(t("settings-apps-passwords"));
  if (app.drives.length) granted.push(t("settings-apps-drives-count", { count: app.drives.length }));
  const folders = app.folders.length + app.readOnlyFolders.length;
  if (folders) granted.push(t("settings-apps-folders-count", { count: folders }));
  for (const device of devices) if (app.devices.includes(device)) granted.push(t("settings-apps-" + device));
  if (app.services.length) granted.push(t("settings-apps-services-count", { count: app.services.length }));
  return granted.length ? list.format(granted) : t("settings-apps-sandbox-only");
}

export function showAccess(app: AppAccess) {
  setDialog(() => () => <Access id={app.id} name={app.name} />);
}

function Access({ id, name }: { id: string; name: string }) {
  const current = createMemo(() => grants()?.find((item) => item.id === id));
  const preview = computer().preview;
  const [drives, choose] = createSignal<PluggedDrive[] | null>(null);
  const [pending, setPending] = createSignal("");
  const [error, setError] = createSignal("");
  const busy = () => !!pending();
  createEffect(() => {
    if (!current()) close();
  });
  const change = (op: string, data: object, revert?: () => void) => {
    if (busy() || preview) return;
    setPending(op);
    setError("");
    run<PluggedDrive[]>(
      op,
      { app: id, ...data },
      (result) => {
        if (op === "drives") choose(result);
        if (op === "giveDrive") choose(null);
      },
      () => setPending(""),
      (reason) => {
        revert?.();
        setError(reason || t("settings-change-failed"));
      },
    );
  };
  const toggle = (key: string, checked: boolean, op: string, payload: (on: boolean) => object, hint?: string) => {
    const label = t("settings-apps-" + key);
    const [selected, select] = createSignal(checked);
    const set = (on: boolean) => {
      if (busy()) return;
      select(on);
      change(op, payload(on), () => select(!on));
    };
    return permissionRow(
      label,
      preview ? (
        <view class="text-sm text-muted">{t(checked ? "settings-allowed" : "settings-denied")}</view>
      ) : (
        <Switch label={label} checked={selected} onChange={set} />
      ),
      hint,
    );
  };
  const rows = (app: AppAccess) => (
    <view class="flex-col pr-1">
      {switches.map((kind) => {
        const value = app[kind];
        if (value === null || (kind === "camera" && app.appImage)) return null;
        return toggle(kind, value, "permission", (allowed) => ({ kind, allowed }));
      })}
      {app.passwords &&
        permissionRow(
          t("settings-apps-passwords"),
          !preview && (
            <Button label={t("settings-apps-passwords-forget")} disabled={busy} onClick={() => change("forget", {})} />
          ),
          t("settings-apps-permissions-allowed", app.passwords),
        )}
      {(app.appImage || app.flatpak) && !app.fullAccess && (
        <Places app={app} preview={preview} change={change} pending={pending} />
      )}
      {app.appImage && !app.fullAccess && (
        <>
          {sandbox.map((key) =>
            toggle(
              key,
              app[key === "internet" ? "online" : key] ?? false,
              "sandbox",
              (on) => ({ switch: key, on }),
              t("settings-apps-" + key + "-hint"),
            ),
          )}
          {devices.map((device) =>
            toggle(
              device,
              app.devices.includes(device),
              "device",
              (on) => ({ device, on }),
              t("settings-apps-" + device + "-hint"),
            ),
          )}
          {app.services.map((service) =>
            permissionRow(
              service,
              !preview && (
                <IconButton
                  icon="x"
                  label={t("settings-apps-service-remove-app", { service })}
                  disabled={busy}
                  onClick={() => change("removeService", { service })}
                />
              ),
              t("settings-apps-service-hint"),
            ),
          )}
        </>
      )}
      {(app.fullAccess || app.appImage || app.flatpak) &&
        permissionRow(
          t("settings-apps-full-access"),
          !preview && (
            <Button
              label={t(app.fullAccess ? "settings-apps-full-access-remove" : "settings-apps-full-access-give")}
              disabled={busy}
              onClick={() =>
                app.fullAccess ? change("revoke", { appImage: app.appImage }) : open("schelf:full-access?" + app.id)
              }
            />
          ),
          t(app.fullAccess ? "settings-apps-full-access-hint" : "settings-apps-full-access-off"),
        )}
    </view>
  );
  const back = () => {
    choose(null);
    setError("");
  };
  const problem = () => error() && <view class="text-sm text-muted">{error()}</view>;
  return () => {
    const choices = drives();
    if (choices)
      return (
        <Dialog
          title={t("settings-apps-drive-give-title", { app: name })}
          size="medium"
          onClose={back}
          actions={<Button label={t("ui-dialog-cancel")} onClick={back} disabled={busy} />}
        >
          <DrivePicker drives={choices} disabled={busy} change={change} />
          {problem}
        </Dialog>
      );
    return (
      <Dialog title={name} size="large" onClose={close} actions={<Button label={t("ui-dialog-done")} primary onClick={close} />}>
        <view class="flex-col min-h-0" style={{ maxHeight: 390 }}>
          <Scroll>
            {() => {
              const app = current();
              return app && rows(app);
            }}
          </Scroll>
        </view>
        {problem}
      </Dialog>
    );
  };
}
