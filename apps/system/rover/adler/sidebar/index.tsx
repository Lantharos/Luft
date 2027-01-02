import { forget, keep, keptAt, name as addressName, servers } from "../navigation/servers/state.tsx";
import { CloudDrives } from "../connections/index.ts";
import { holding, quota, quotas } from "../connections/drives.tsx";
import { path, uri } from "../connections/state.tsx";
import { lockFolder, openFolderItems } from "../encryption/index.ts";
import { after, copyText, createEffect, createSignal, onCleanup, untrack, type Child } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import {
  Button,
  ConfirmDialog,
  createContextMenu,
  Dialog,
  Icon,
  IconButton,
  openDialog,
  RichText,
  Selectable,
  showMessage,
  SidebarItem,
  Sidebar as Navigation,
  Spinner,
  colors,
  t,
  type MenuItem,
} from "@lantharos/kontur";
import { type Browser, type Place, label } from "../model.ts";
import { Places } from "./places.tsx";
import type { Tabs } from "../navigation/tabs.tsx";

const NEARLY_FULL = 0.9;

interface Space {
  fraction: number;
  free: string;
  total: string;
}

export interface Device extends Place {
  space: Space | null;
  action: "unmount" | "eject" | "disconnect" | null;
  foreign: boolean;
  disk: boolean;
}

/** An encrypted folder that’s open, which mounts like a drive does. */
const isUnlocked = (place: Place) => place.icon === "lock-open";

export const devices = feed<Device[]>("rover.devices");
export function MountedDrives({
  visit,
  children,
}: {
  visit?: (uri: string) => void;
  children: (drive: Device) => Child;
}) {
  const mounts = (cloud: boolean) =>
    devices()
      ?.filter((mount) => (mount.icon === "cloud") === cloud)
      .map(children);
  return (
    <>
      {() => mounts(false)}
      {visit && <WindowsDrives visit={visit} />}
      {() => mounts(true)}
    </>
  );
}

const systemSpace = feed<Space | null>("rover.systemSpace");

export function capacity(mount?: Device) {
  if (mount?.icon === "cloud") return quota(quotas()?.[mount.uri]);
  const space = mount ? mount.space : systemSpace();
  if (!space) return;
  const { fraction, free, total } = space;
  return { fraction, total, label: t("rover-drive-summary", { free, total }), low: fraction >= NEARLY_FULL };
}

const manageable = feed<boolean>("rover.manageable");
const detached = feed<[string, string | null]>("rover.detached");
const [removing, update] = createSignal(new Set<string>());

function contains(root: string, path?: string) {
  return path === root || path?.startsWith(root.endsWith("/") ? root : root + "/");
}

/** Says how to take over a drive that another account owns. */
function explain(drive: Device) {
  const command = `sudo chown -R "$USER": "${path(drive)}"`;
  const [before, after] = t("rover-drive-foreign", { drive: drive.name, command }).split(command);
  openDialog((close) => (
    <Dialog
      title={drive.name}
      onClose={close}
      actions={<Button primary label={t("rover-drive-foreign-copy")} onClick={() => copyText(command)} />}
    >
      <Selectable>
        <RichText parts={[{ text: before! }, { text: command, code: true }, { text: after! }]} />
      </Selectable>
    </Dialog>
  ));
}

export function DriveNotice({ app }: { app: Browser }) {
  const [dismissed, dismiss] = createSignal(new Set<string>());
  return () => {
    const location = app.location();
    const drive = devices()
      ?.filter((item) => contains(item.uri, location))
      .sort((a, b) => b.uri.length - a.uri.length)[0];
    if (!drive?.foreign || dismissed().has(drive.uri)) return;
    return (
      <view class="shrink-0 items-center mx-4 my-2 pl-3 pr-1 py-1 gap-2.5 rounded-group bg-raised">
        <Icon name="lock" size={16} color={colors.muted} />
        <view class="grow w-0 text-caption">{t("rover-drive-owner-notice", { drive: drive.name })}</view>
        <Button label={t("ui-details")} onClick={() => explain(drive)} />
        <IconButton label={t("rover-dismiss")} icon="x" onClick={() => dismiss(new Set(dismissed()).add(drive.uri))} />
      </view>
    );
  };
}

function detach(mount: Device) {
  if (removing().has(mount.uri)) return;
  update(new Set(removing()).add(mount.uri));
  post("rover.detach", mount.uri);
}

const actionKey = (mount: Device) =>
  mount.action === "disconnect" ? "rover-network-disconnect" : "rover-drive-" + mount.action;

export function Remove({ mount }: { mount: Device }) {
  const busy = () => removing().has(mount.uri);
  const [waiting, wait] = createSignal(false);
  createEffect(() => {
    if (busy()) onCleanup(after(900, () => wait(true)));
    else wait(false);
  });
  return () =>
    waiting() ? (
      <view class="size-[33px] items-center justify-center">
        <Spinner />
      </view>
    ) : (
      <IconButton
        icon="media-eject"
        label={t(actionKey(mount) + "-named", { name: mount.name })}
        disabled={busy}
        onClick={() => detach(mount)}
      />
    );
}

/** What can be done with a drive, wherever it’s shown. */
function driveMenu(app: Browser, tabs: Tabs, drive: Place | Device): MenuItem[][] {
  if (removing().has(drive.uri)) return [];
  const groups: MenuItem[][] = [
    [
      { label: t("rover-open"), icon: "folder-open", onClick: () => app.visit(drive.uri) },
      { label: t("rover-place-open-in-new-tab"), icon: "windows", onClick: () => tabs.add(drive) },
    ],
  ];
  if (isUnlocked(drive)) return [...groups, openFolderItems(app, path(drive))];
  if (drive.uri.startsWith("file:") && drive.icon !== "cloud") {
    const about: MenuItem[] = [];
    if (manageable()) {
      about.push({
        label: t("rover-menu-explore-space"),
        icon: "chart-pie",
        onClick: () => post("rover.space", drive.uri),
      });
      if (!("disk" in drive) || drive.disk)
        about.push({
          label: t("rover-drive-manage"),
          icon: "drive-harddisk",
          onClick: () => post("rover.manageDrive", drive.uri),
        });
    }
    about.push({ label: t("rover-menu-properties"), icon: "info", onClick: () => app.ask({ type: "drive", drive }) });
    groups.push(about);
  }
  if (drive.icon === "server") {
    const kept = keptAt(drive.uri);
    groups.push([
      kept
        ? { label: t("rover-menu-remove-from-sidebar"), icon: "minus", onClick: () => forget(kept.uri, true) }
        : { label: t("rover-connect-keep"), icon: "bookmark", onClick: () => keep(drive.uri) },
    ]);
  }
  if ("action" in drive && drive.action)
    groups.push([{ label: t(actionKey(drive)), icon: "media-eject", onClick: () => detach(drive) }]);
  return groups;
}

interface WindowsDrive {
  device: string;
  name: string;
  hibernated: boolean;
}

function WindowsDrives({ visit }: { visit: (uri: string) => void }) {
  const drives = feed<WindowsDrive[]>("rover.windows");
  const opened = feed<[string, { Ok: string } | { Err: string }]>("rover.windowsOpened");
  const [pending, setPending] = createSignal(new Map<string, string>());
  createEffect(() => {
    const response = opened();
    if (!response) return;
    const [device, result] = response;
    const active = new Map(untrack(pending));
    const name = active.get(device);
    if (name === undefined) return;
    active.delete(device);
    setPending(active);
    if ("Ok" in result) return untrack(() => visit(uri(result.Ok)));
    showMessage(t("rover-windows-failed", { name }), result.Err);
  });
  function request({ device, hibernated, name }: WindowsDrive) {
    if (pending().has(device)) return;
    const open = () => {
      setPending(new Map(pending()).set(device, name));
      post("rover.openWindows", [device, hibernated]);
    };
    if (!hibernated) return open();
    openDialog((close) => (
      <ConfirmDialog
        title={t("rover-windows-asleep-title")}
        detail={t("rover-windows-asleep-description")}
        confirm={t("rover-windows-open-read-only")}
        destructive={false}
        onConfirm={() => {
          close();
          open();
        }}
        onClose={close}
      />
    ));
  }
  return () =>
    drives()?.map((drive) => (
      <SidebarItem
        icon="drive-harddisk"
        label={drive.name}
        trailing={() => pending().has(drive.device) && <Spinner />}
        onClick={() => request(drive)}
      />
    ));
}

function Mounted({ app, tabs, mount }: { app: Browser; tabs: Tabs; mount: Place | Device }) {
  const { onMenu, menu } = createContextMenu(() => driveMenu(app, tabs, mount));
  const busy = () => removing().has(mount.uri);
  const device = "action" in mount ? mount : undefined;
  return (
    <view class="relative flex-col" onMenu={onMenu}>
      <view class="items-center">
        <view
          class="grow min-w-0 flex-col"
          onFiles={app.dropTarget(mount.uri, () => app.visit(mount.uri))}
          onMiddleClick={() => !busy() && tabs.add(mount)}
        >
          <SidebarItem
            icon={isUnlocked(mount) ? "folder" : mount.icon}
            label={mount.name}
            meter={device && capacity(device)}
            selected={() => app.location() === mount.uri}
            onClick={() => !busy() && app.visit(mount.uri)}
          />
        </view>
        {device?.icon === "media-removable" && device.action && <Remove mount={device} />}
        {isUnlocked(mount) && (
          <IconButton
            icon="lock"
            label={t("rover-vault-lock-now", { name: mount.name })}
            onClick={() => lockFolder(app, path(mount))}
          />
        )}
      </view>
      {menu}
    </view>
  );
}

/** The servers that were kept, then any others that are connected. */
function Servers({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return () => {
    const connected = devices()?.filter(({ icon }) => icon === "server") ?? [];
    const kept = (servers()?.[1] ?? []).map(({ uri }) => {
      const place: Place = { uri, name: addressName(uri), icon: "server" };
      const device = connected.find((device) => keptAt(device.uri)?.uri === uri);
      return device ? { ...device, name: place.name } : place;
    });
    return [...kept, ...connected.filter(({ uri }) => !keptAt(uri))].map((mount) => (
      <Mounted app={app} tabs={tabs} mount={mount} />
    ));
  };
}

export function Sidebar({ app, tabs }: { app: Browser; tabs: Tabs }) {
  createEffect(() => {
    const response = detached();
    if (!response) return;
    const [root, error] = response;
    untrack(() => {
      const active = new Set(removing());
      if (!active.delete(root)) return;
      update(active);
      if (error) app.fail(error);
    });
  });
  let around: Device | undefined;
  createEffect(() => {
    const here = app.location();
    const mounts = devices();
    if (!mounts) return;
    const gone = around && contains(around.uri, here) && !mounts.some(({ uri }) => uri === around!.uri);
    around = mounts.find(({ uri }) => contains(uri, here));
    const home = gone && app.places()?.find((place) => place.icon === "user-home");
    if (home) untrack(() => app.visit(home.uri));
  });
  return (
    <Navigation search={{ label: t("rover-filter-folder"), value: app.query, onChange: app.search }}>
      <Places app={app} tabs={tabs} />
      <view class="flex-col shrink-0 pt-3">
        {() => {
          const root = app.places()?.find((place) => place.icon === "drive-harddisk");
          if (!root) return;
          const menu = createContextMenu(() => driveMenu(app, tabs, root));
          return (
            <view
              class="relative flex-col"
              onMenu={menu.onMenu}
              onFiles={app.dropTarget(root.uri, () => app.visit(root.uri))}
              onMiddleClick={() => tabs.add(root)}
            >
              <SidebarItem
                icon={root.icon}
                label={label(root)}
                meter={capacity()}
                selected={() => app.location() === root.uri}
                onClick={() => app.visit(root.uri)}
              />
              {menu.menu}
            </view>
          );
        }}
        <MountedDrives visit={app.visit}>
          {(mount) => {
            if (mount.icon === "server" || (mount.icon === "cloud" && holding(path(mount)))) return;
            return <Mounted app={app} tabs={tabs} mount={mount} />;
          }}
        </MountedDrives>
        <Servers app={app} tabs={tabs} />
        <CloudDrives app={app} tabs={tabs} />
      </view>
    </Navigation>
  );
}
