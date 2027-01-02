import { createMemo } from "@lantharos/adler";
import { Button, Dialog, openDialog, t, Tiles, ToggleTile, type IconName } from "@lantharos/kontur";
import {
  preview,
  sandbox,
  setSandbox,
  type Entry,
  type Permissions,
  type Sandbox,
  type SandboxSwitch,
} from "../commands.ts";
import { Abilities } from "../permissions/abilities.tsx";
import { permissions, type Access } from "../store/access.ts";
import { createOptions, OptionsDialog, Restart } from "./options.tsx";

/** What of a sandbox each switch opens, by the part it’s in. */
const SWITCHES = {
  microphone: ["devices", "microphone"],
  camera: ["devices", "camera"],
  power: ["devices", "power"],
  downloads: ["filesystems", "xdg-download"],
  x11: ["sockets", "x11"],
} as const satisfies Record<Exclude<SandboxSwitch, "fullAccess">, [keyof Permissions, string]>;
type Switch = keyof typeof SWITCHES;

function without(access: Permissions, item: Switch): Permissions {
  const [part, name] = SWITCHES[item];
  return { ...access, [part]: access[part].filter((other) => other !== name) };
}

function turned(state: Sandbox, item: Switch, on: boolean): Sandbox {
  const [part, name] = SWITCHES[item];
  const access = without(state.access, item);
  return { ...state, access: on ? { ...access, [part]: [...access[part], name] } : access };
}

/** What an app may use, without what has a switch. */
function unlisted(state: Sandbox): Access {
  if (state.fullAccess) return state;
  const switches = Object.keys(SWITCHES) as Switch[];
  return { ...state, access: switches.reduce(without, state.access) };
}

function askFullAccess(name: string, reason: string | null, allow: () => void) {
  openDialog((close) => (
    <Dialog
      title={t("app-full-access-consent-title", { name })}
      size="medium"
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button
            primary
            label={t("app-full-access-consent-confirm")}
            onClick={() => {
              close();
              allow();
            }}
          />
        </>
      }
    >
      {reason && <view class="text-body text-muted">{t("app-full-access-declared", { reason })}</view>}
      <Abilities rows={permissions({ fullAccess: true })} />
    </Dialog>
  ));
}

/** What a sandboxed app may use. Asks for full access right away for an app that needs it. */
export const openSandbox = (app: Entry, wantsFullAccess = false) =>
  openDialog((close) => <SandboxDialog app={app} wantsFullAccess={wantsFullAccess} close={close} />);

interface SandboxDialogProps {
  app: Entry;
  wantsFullAccess: boolean;
  close: () => void;
}

function SandboxDialog({ app, wantsFullAccess, close }: SandboxDialogProps) {
  const { key, name, source } = app;
  const options = createOptions(() => sandbox(key));
  const turnFullAccess = (state: Sandbox, on: boolean) => {
    const turn = () => void options.change(() => setSandbox(key, "fullAccess", on), { ...state, fullAccess: on });
    if (on) askFullAccess(name, state.reason, turn);
    else turn();
  };
  return (
    <OptionsDialog
      title={t("app-sandbox-title", { name })}
      size="medium"
      options={options}
      close={close}
      end={<Restart app={key} name={name} options={options} />}
    >
      {(value) => {
        if (wantsFullAccess && !value().fullAccess && !preview()) turnFullAccess(value(), true);
        const full = createMemo(() => value().fullAccess);
        const home = createMemo(() => value().access.filesystems.includes("home"));
        const reason = createMemo(() => value().reason);
        const tile = (item: Switch, icon: IconName, label: string) => {
          const [part, name] = SWITCHES[item];
          return (
            <ToggleTile
              icon={icon}
              label={label}
              checked={() => (value().access[part] as string[]).includes(name)}
              disabled={preview}
              onChange={(on) => void options.change(() => setSandbox(key, item, on), turned(value(), item, on))}
            />
          );
        };
        return (
          <view class="flex-col gap-5">
            <view class="flex-col gap-2">
              <ToggleTile
                icon="shield-off"
                label={t("app-full-access")}
                checked={full}
                disabled={preview}
                onChange={(on) => turnFullAccess(value(), on)}
              />
              {() =>
                reason() && (
                  <view class="text-body text-muted px-1">
                    {t("app-full-access-declared", { reason: reason()! })}
                  </view>
                )
              }
              {() =>
                source === "appImage" &&
                !full() && (
                  <Tiles narrowest={180} fill>
                    {[
                      tile("microphone", "mic", t("app-sandbox-microphone")),
                      tile("camera", "camera", t("app-sandbox-camera")),
                      tile("power", "battery-medium", t("app-sandbox-power")),
                      !home() && tile("downloads", "folder-download", t("app-sandbox-downloads")),
                      tile("x11", "app-window", t("app-sandbox-x11")),
                    ]}
                  </Tiles>
                )
              }
            </view>
            {() => <Abilities rows={permissions(source === "appImage" ? unlisted(value()) : value())} />}
          </view>
        );
      }}
    </OptionsDialog>
  );
}
