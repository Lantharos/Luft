import { createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import {
  Button,
  Dialog,
  Failure,
  openDialog,
  SelectTile,
  Spinner,
  t,
  Tiles,
  ToggleTile,
  type IconName,
} from "@lantharos/kontur";
import { Abilities } from "../permissions/abilities.tsx";
import { Restart } from "../permissions/restart.tsx";
import { permissions, type Access } from "../store/access.ts";
import { preview, type Installed, type Response } from "../store/data.ts";

interface State extends Access {
  restart?: boolean;
  pinned: boolean;
  floating: boolean;
  transparent: boolean;
  allow: boolean;
  banners: boolean;
  "lock-screen": boolean;
  "lock-screen-content": boolean;
  lockEnabled: boolean;
  keep: boolean;
  sound: string;
  dnd: string;
}
type Value = boolean | string;
interface Settings {
  state: () => State;
  /** How a setting stands, or will once the change that was just made is through. */
  value: (setting: string) => Value | undefined;
  change: (setting: string, value: Value) => void;
}

const preferences = feed<Response<State> & { key: string }>("schelf.preferences");
const sounds = ["automatic", "luft", "app", "none"];
const interruptions = ["never", "urgent", "always"];

const sandboxed: Record<string, (access: Access["access"]) => boolean | undefined> = {
  microphone: (access) => access?.devices?.includes("microphone"),
  camera: (access) => access?.devices?.includes("camera"),
  downloads: (access) => access?.filesystems?.includes("xdg-download"),
  x11: (access) => access?.sockets?.includes("x11"),
};

/** What an app may use, without what has a switch. */
function unlisted({ access, ...state }: State): Access {
  if (!access || state.fullAccess) return { ...state, access };
  const without = (list: string[] = [], names: string[]) => list.filter((name) => !names.includes(name));
  return {
    ...state,
    access: {
      ...access,
      devices: without(access.devices, ["microphone", "camera"]),
      filesystems: without(access.filesystems, ["xdg-download"]),
      sockets: without(access.sockets, ["x11"]),
    },
  };
}

interface SettingProps {
  of: Settings;
  setting: string;
  icon: IconName;
  label: string;
  detail?: string;
  tall?: boolean;
  off?: () => boolean;
}

function Setting({ of, setting, off, ...tile }: SettingProps) {
  return (
    <ToggleTile
      {...tile}
      checked={() => !!of.value(setting)}
      disabled={() => !!preview() || !!off?.()}
      onChange={(on) => of.change(setting, on)}
    />
  );
}

function Alerts({ of }: { of: Settings }) {
  const hidden = !untrack(of.state).lockEnabled;
  const silent = () => !of.value("allow");
  const choice = (setting: "sound" | "dnd", icon: IconName, options: string[]) => (
    <SelectTile
      icon={icon}
      label={t(`app-notifications-${setting}`)}
      value={() => of.value(setting) as string}
      options={options.map((option) => [option, t(`app-notifications-${setting}-${option}`)] as const)}
      onChange={(option) => of.change(setting, option)}
      disabled={() => silent() || !!preview()}
    />
  );
  return (
    <view class="flex-col gap-2">
      <Setting of={of} setting="allow" icon="bell" label={t("app-notifications-allow")} />
      <Tiles narrowest={200}>
        {[
          <Setting of={of} setting="banners" icon="panel-top" label={t("app-notifications-banners")} off={silent} />,
          <Setting of={of} setting="keep" icon="list" label={t("app-notifications-keep")} off={silent} />,
          <Setting
            of={of}
            setting="lock-screen"
            icon="lock"
            label={t("app-notifications-lock-screen")}
            detail={hidden ? t("app-notifications-lock-screen-hidden") : undefined}
            off={() => silent() || hidden}
          />,
          <Setting
            of={of}
            setting="lock-screen-content"
            icon="eye"
            label={t("app-notifications-lock-screen-content")}
            off={() => silent() || hidden || !of.value("lock-screen")}
          />,
          choice("sound", "volume-2", sounds),
          choice("dnd", "bell-off", interruptions),
        ]}
      </Tiles>
    </view>
  );
}

function Desktop({ of }: { of: Settings }) {
  return (
    <Tiles columns={3} narrowest={130}>
      {[
        <Setting of={of} setting="pinned" icon="layout-grid" label={t("store-pin-to-start")} tall />,
        <Setting of={of} setting="floating" icon="picture-in-picture-2" label={t("store-float-when-tiling")} tall />,
        <Setting of={of} setting="transparent" icon="blend" label={t("store-see-through")} tall />,
      ]}
    </Tiles>
  );
}

function askFullAccess(name: string, reason: string | undefined, allow: () => void) {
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

function Sandbox({ of, name, appImage }: { of: Settings; name: string; appImage: boolean }) {
  const full = createMemo(() => !!of.value("fullAccess"));
  const home = createMemo(() => !!of.state().access?.filesystems?.includes("home"));
  return (
    <view class="flex-col gap-5">
      <view class="flex-col gap-2">
        <ToggleTile
          icon="shield-off"
          label={t("app-full-access")}
          checked={full}
          disabled={() => !!preview()}
          onChange={(on) => {
            if (on) askFullAccess(name, of.state().reason, () => of.change("fullAccess", true));
            else of.change("fullAccess", false);
          }}
        />
        {() => {
          const { reason } = of.state();
          return reason && <view class="text-body text-muted px-1">{t("app-full-access-declared", { reason })}</view>;
        }}
        {() =>
          appImage &&
          !full() && (
            <Tiles narrowest={180} fill>
              {[
                <Setting of={of} setting="microphone" icon="mic" label={t("app-sandbox-microphone")} />,
                <Setting of={of} setting="camera" icon="camera" label={t("app-sandbox-camera")} />,
                !home() && (
                  <Setting of={of} setting="downloads" icon="folder-download" label={t("app-sandbox-downloads")} />
                ),
                <Setting of={of} setting="x11" icon="app-window" label={t("app-sandbox-x11")} />,
              ]}
            </Tiles>
          )
        }
      </view>
      {() => <Abilities rows={permissions(appImage ? unlisted(of.state()) : of.state())} />}
    </view>
  );
}

interface Target {
  key: string;
  name: string;
  appImage?: boolean;
  wantsFullAccess?: boolean;
}

/** Opens what can be set for an app: `notify/`, `desktop/` or, for a sandboxed app, what it may use. */
export const openPreferences = (target: Target) => openDialog((close) => <Preferences target={target} close={close} />);

export const reviewAccess = (record: Installed, wantsFullAccess = false) =>
  openPreferences({ key: record.key, name: record.name, appImage: record.source === "appImage", wantsFullAccess });

function Preferences({ target, close }: { target: Target; close: () => void }) {
  const { key, name, appImage = false, wantsFullAccess } = target;
  const [state, know] = createSignal<State | null>(null);
  const [asked, ask] = createSignal<Record<string, Value>>({});
  const [busy, wait] = createSignal("");
  const [error, fail] = createSignal("");
  const loaded = createMemo(() => !!state());
  const change = (setting?: string, on?: Value) => {
    if (untrack(busy)) return;
    wait(setting ?? "loading");
    fail("");
    if (setting) ask({ [setting]: on! });
    post(setting === "restart" ? "activate:schelf.preferences" : "schelf.preferences", { key, setting, on });
  };
  const last = untrack(preferences);
  createEffect(() => {
    const reply = preferences();
    if (reply?.key !== key || reply === last) return;
    const first = !untrack(loaded);
    if (reply.data) know(reply.data);
    ask({});
    fail(reply.error ?? "");
    wait("");
    if (first && wantsFullAccess && reply.data && !reply.data.fullAccess && !untrack(preview))
      untrack(() => askFullAccess(name, reply.data!.reason, () => change("fullAccess", true)));
  });
  change();
  const settings: Settings = {
    state: () => state()!,
    change,
    value: (setting) =>
      asked()[setting] ??
      (sandboxed[setting] ? sandboxed[setting](state()!.access) : (state()![setting as keyof State] as Value)),
  };
  const desktop = key.startsWith("desktop/");
  const notifications = key.startsWith("notify/");
  return (
    <Dialog
      title={
        notifications ? t("app-notifications") : desktop ? t("store-start-windows") : t("app-sandbox-title", { name })
      }
      size={notifications ? "large" : "medium"}
      onClose={close}
    >
      {() => {
        if (!loaded())
          return busy() ? (
            <view class="justify-center py-8">
              <Spinner />
            </view>
          ) : (
            <Failure title={t("app-options-failed")} reason={error()} onRetry={() => change()} />
          );
        return untrack(() =>
          notifications ? (
            <Alerts of={settings} />
          ) : desktop ? (
            <Desktop of={settings} />
          ) : (
            <Sandbox of={settings} name={name} appImage={appImage} />
          ),
        );
      }}
      {() =>
        state()?.restart && (
          <Restart name={name} busy={() => busy() === "restart"} restart={() => change("restart", true)} />
        )
      }
      {() => loaded() && error() && <view class="text-danger text-body">{error()}</view>}
    </Dialog>
  );
}
