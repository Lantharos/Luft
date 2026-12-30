import { SavedServers } from "../navigation/server.tsx";
import { CloudDrives } from "../connections/index.tsx";
import { holding, quota, quotas } from "../connections/drives.tsx";
import { path, uri } from "../connections/state.tsx";
import { after, createEffect, createSignal, feed, onCleanup, post, untrack, type Child } from "@lantharos/adler";
import {
  createContextMenu,
  Button,
  Dialog,
  Icon,
  IconButton,
  SidebarItem,
  Sidebar as Navigation,
  Spinner,
  colors,
  t,
  type MenuItem,
} from "@luft/kontur";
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
export function driveMenu(app: Browser, tabs: Tabs, drive: Place | Device): MenuItem[][] {
  if (removing().has(drive.uri)) return [];
  const groups: MenuItem[][] = [
    [
      { label: t("rover-open"), icon: "folder-open", run: () => app.visit(drive.uri) },
      { label: t("rover-place-open-in-new-tab"), icon: "windows", run: () => tabs.add(drive) },
    ],
  ];
  if (drive.uri.startsWith("file:") && drive.icon !== "cloud") {
    const about: MenuItem[] = [];
    if (manageable()) {
      about.push({
        label: t("rover-menu-explore-space"),
        icon: "chart-pie",
        run: () => post("rover.space", drive.uri),
      });
      if (!("disk" in drive) || drive.disk)
        about.push({
          label: t("rover-drive-manage"),
          icon: "drive-harddisk",
          run: () => post("rover.manageDrive", drive.uri),
        });
    }
    about.push({ label: t("rover-menu-properties"), icon: "info", run: () => app.ask({ type: "drive", drive }) });
    groups.push(about);
  }
  if ("action" in drive && drive.action)
    groups.push([{ label: t(actionKey(drive)), icon: "media-eject", run: () => detach(drive) }]);
  return groups;
}

interface WindowsDrive {
  device: string;
  name: string;
  hibernated: boolean;
}

const [panel, setPanel] = createSignal<(() => Child) | null>(null);
export const driveDialog = () => panel()?.();
const close = () => setPanel(null);
const show = (render: () => Child) => setPanel(() => render);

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
    show(() => (
      <Dialog
        title={t("rover-windows-failed", { name })}
        onClose={close}
        actions={<Button primary label={t("rover-ok")} onClick={close} />}
      >
        <view class="text-body">{result.Err}</view>
      </Dialog>
    ));
  });
  function request({ device, hibernated, name }: WindowsDrive) {
    if (pending().has(device)) return;
    const open = () => {
      setPending(new Map(pending()).set(device, name));
      post("rover.openWindows", [device, hibernated]);
    };
    if (!hibernated) return open();
    show(() => (
      <Dialog
        title={t("rover-windows-asleep-title")}
        onClose={close}
        actions={
          <>
            <Button label={t("rover-cancel")} onClick={close} />
            <Button
              primary
              label={t("rover-windows-open-read-only")}
              onClick={() => {
                close();
                open();
              }}
            />
          </>
        }
      >
        <view class="text-body">{t("rover-windows-asleep-description")}</view>
      </Dialog>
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

export function Sidebar({ app, tabs }: { app: Browser; tabs: Tabs }) {
  createEffect(() => {
    const response = detached();
    if (!response) return;
    const [root, error] = response;
    untrack(() => {
      const active = new Set(removing());
      if (!active.delete(root)) return;
      update(active);
      if (error) return app.ask({ type: "error", message: error });
      const home = app.places()?.find((place) => place.icon === "user-home");
      if (home && contains(root, app.location())) app.visit(home.uri);
    });
  });
  return (
    <Navigation value={app.query} onChange={app.search} placeholder={t("rover-filter-folder")}>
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
            if (mount.icon === "cloud" && holding(path(mount))) return;
            const menu = createContextMenu(() => driveMenu(app, tabs, mount));
            const busy = () => removing().has(mount.uri);
            return (
              <view class="relative flex-col" onMenu={menu.onMenu}>
                <view class="items-center">
                  <view
                    class="grow min-w-0 flex-col"
                    onFiles={app.dropTarget(mount.uri, () => app.visit(mount.uri))}
                    onMiddleClick={() => !busy() && tabs.add(mount)}
                  >
                    <SidebarItem
                      icon={mount.icon}
                      label={mount.name}
                      meter={capacity(mount)}
                      selected={() => app.location() === mount.uri}
                      onClick={() => !busy() && app.visit(mount.uri)}
                    />
                  </view>
                  {mount.icon === "media-removable" && mount.action && <Remove mount={mount} />}
                </view>
                {menu.menu}
              </view>
            );
          }}
        </MountedDrives>
        <SavedServers active={app.location} />
        <CloudDrives app={app} />
      </view>
    </Navigation>
  );
}
