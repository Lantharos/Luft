import { createEffect, createMemo, createTask, open, untrack } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Group,
  IconButton,
  localized,
  openDialog,
  Row,
  Section,
  Sections,
  SwitchRow,
  t,
  ValueRow,
} from "@lantharos/kontur";
import {
  appAccess,
  computer,
  forgetAppPasswords,
  revokeFullAccess,
  setAppDevice,
  setAppPermission,
  setAppSandbox,
  takeService,
  type AppAccess,
  type SandboxDevice,
  type SandboxSwitch,
  type Switchable,
} from "../../commands";
import { Places } from "./places";

const switches: Switchable[] = ["location", "camera", "clipboard"];
const sandbox: SandboxSwitch[] = ["microphone", "camera", "power", "downloads", "internet", "x11"];
const devices: SandboxDevice[] = ["usb", "serial"];
const list = localized((_, language) => new Intl.ListFormat(language));

export function summary(app: AppAccess) {
  if (app.fullAccess) return t("settings-apps-full-access");
  const granted = switches.filter((kind) => app[kind]).map((kind) => t(`settings-apps-${kind}`));
  if (app.microphone) granted.push(t("settings-apps-microphone"));
  if (app.power) granted.push(t("settings-apps-power"));
  if (app.passwords?.allowed) granted.push(t("settings-apps-passwords"));
  if (app.drives.length) granted.push(t("settings-apps-drives-count", { count: app.drives.length }));
  const folders = app.folders.length + app.readOnlyFolders.length;
  if (folders) granted.push(t("settings-apps-folders-count", { count: folders }));
  for (const device of devices) if (app.devices.includes(device)) granted.push(t(`settings-apps-${device}`));
  if (app.services.length) granted.push(t("settings-apps-services-count", { count: app.services.length }));
  return granted.length ? list().format(granted) : t("settings-apps-sandbox-only");
}

export function showAccess({ id, name }: AppAccess) {
  openDialog((close) => <Access id={id} name={name} close={close} />);
}

function Access({ id, name, close }: { id: string; name: string; close: () => void }) {
  const current = createMemo(() => appAccess()?.find((app) => app.id === id));
  const { preview } = computer();
  const { busy, run, error } = createTask((work: () => Promise<unknown>) => work());
  const change = (work: () => Promise<unknown>) => {
    if (!busy()) void run(work);
  };
  createEffect(() => {
    if (!current()) untrack(close);
  });
  const toggle = (label: string, checked: boolean, allow: (on: boolean) => Promise<unknown>, hint?: string) => {
    if (preview)
      return <ValueRow label={label} detail={hint} value={t(checked ? "settings-allowed" : "settings-denied")} />;
    return (
      <SwitchRow
        label={label}
        detail={hint}
        checked={() => checked}
        disabled={busy}
        onChange={(on) => change(() => allow(on))}
      />
    );
  };
  const rows = (app: AppAccess) => {
    const sandboxed = app.appImage && !app.fullAccess;
    const asked = switches.filter((kind) => app[kind] !== null && !(kind === "camera" && app.appImage));
    return (
      <Sections>
        {(asked.length > 0 || app.passwords) && (
          <Group>
            {asked.map((kind) =>
              toggle(t(`settings-apps-${kind}`), app[kind]!, (on) => setAppPermission(id, kind, on)),
            )}
            {app.passwords && (
              <Row label={t("settings-apps-passwords")} detail={t("settings-apps-permissions-allowed", app.passwords)}>
                {!preview && (
                  <Button
                    label={t("settings-apps-passwords-forget")}
                    disabled={busy}
                    onClick={() => change(() => forgetAppPasswords(id))}
                  />
                )}
              </Row>
            )}
          </Group>
        )}
        {(app.appImage || app.flatpak) && !app.fullAccess && (
          <Places app={app} preview={preview} change={change} busy={busy} />
        )}
        {sandboxed && (
          <Section title={t("settings-apps-sandbox")}>
            <Group>
              {sandbox.map((key) =>
                toggle(
                  t(`settings-apps-${key}`),
                  app[key === "internet" ? "online" : key] ?? false,
                  (on) => setAppSandbox(id, key, on),
                  t(`settings-apps-${key}-hint`),
                ),
              )}
              {devices.map((device) =>
                toggle(
                  t(`settings-apps-${device}`),
                  app.devices.includes(device),
                  (on) => setAppDevice(id, device, on),
                  t(`settings-apps-${device}-hint`),
                ),
              )}
              {app.services.map((service) => (
                <Row label={service} detail={t("settings-apps-service-hint")}>
                  {!preview && (
                    <IconButton
                      icon="x"
                      label={t("settings-apps-service-remove-app", { service })}
                      disabled={busy}
                      onClick={() => change(() => takeService(id, service))}
                    />
                  )}
                </Row>
              ))}
            </Group>
          </Section>
        )}
        {(app.fullAccess || app.appImage || app.flatpak) && (
          <Group>
            <Row
              label={t("settings-apps-full-access")}
              detail={t(app.fullAccess ? "settings-apps-full-access-hint" : "settings-apps-full-access-off")}
            >
              {!preview && (
                <Button
                  label={t(app.fullAccess ? "settings-apps-full-access-remove" : "settings-apps-full-access-give")}
                  disabled={busy}
                  onClick={() =>
                    app.fullAccess ? change(() => revokeFullAccess(id, app.appImage)) : open("schelf:full-access?" + id)
                  }
                />
              )}
            </Row>
          </Group>
        )}
      </Sections>
    );
  };
  return (
    <Dialog
      title={name}
      size="large"
      onClose={close}
      actions={
        <>
          <view class="grow min-w-0 text-body text-danger">{() => error()?.message}</view>
          <Button label={t("ui-dialog-done")} primary onClick={close} />
        </>
      }
    >
      {() => {
        const app = current();
        return app && rows(app);
      }}
    </Dialog>
  );
}
