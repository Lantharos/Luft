import { ContextMenu, type Item } from "../actions.tsx";
import { SavedServers } from "./server.tsx";
import { CloudDrives } from "../connections/index.tsx";
import { holding } from "../connections/drives.tsx";
import { path, uri } from "../connections/state.tsx";
import { after, createEffect, createSignal, feed, onCleanup, post, untrack, type Child } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Icon,
  IconButton,
  SidebarItem,
  Sidebar as Navigation,
  Spinner,
  colors,
  t,
} from "@luft/porcelain";
import { type Browser, type Place, label } from "../model.ts";
import { Places } from "./places.tsx";
import type { Tabs } from "./tabs.tsx";

interface Device extends Place {
  used: number | null;
  free: string | null;
  total: string | null;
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

export function Capacity({ mount }: { mount: Device }) {
  if (mount.used === null || !mount.free || !mount.total) return null;
  return (
    <view
      class="h-1 bg-selected rounded-full ml-[43px] mr-4"
      accessibility={{
        role: "label",
        label: t("rover-drive-summary", { free: mount.free, total: mount.total }),
      }}
    >
      <view class="rounded-full" style={{ width: `${mount.used * 100}%`, background: colors.accent }} />
    </view>
  );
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
      <view class="shrink-0 items-center mx-4 my-2 pl-3 pr-1 py-1 gap-2.5 rounded-[14px] bg-raised">
        <Icon name="lock" size={16} color={colors.muted} />
        <view class="grow w-0 text-[13px]">{t("rover-drive-owner-notice", { drive: drive.name })}</view>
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

function Remove({ mount }: { mount: Device }) {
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

function driveMenu(app: Browser, tabs: Tabs, drive: Place | Device) {
  const id = "drive:" + drive.uri;
  let point: [number, number] = [0, 0];
  const choices = () => {
    const rows: Item[] = [
      { label: t("rover-open"), icon: "folder-open", run: () => app.visit(drive.uri) },
      { label: t("rover-place-open-in-new-tab"), icon: "windows", run: () => tabs.add(drive) },
    ];
    if (drive.uri.startsWith("file:") && drive.icon !== "cloud") {
      const disk = !("disk" in drive) || drive.disk;
      if (manageable() && disk)
        rows.push({
          label: t("rover-drive-manage"),
          icon: "drive-harddisk",
          divider: true,
          run: () => post("rover.manageDrive", drive.uri),
        });
      if (manageable())
        rows.push({
          label: t("rover-menu-explore-space"),
          icon: "chart-pie",
          divider: !disk,
          run: () => post("rover.space", drive.uri),
        });
      rows.push({
        label: t("rover-menu-properties"),
        icon: "info",
        divider: !manageable(),
        run: () => app.ask({ type: "drive", drive }),
      });
    }
    if ("action" in drive && drive.action) {
      rows.push({ label: t(actionKey(drive)), icon: "media-eject", divider: true, run: () => detach(drive) });
    }
    return rows;
  };
  return {
    open(x: number, y: number) {
      point = [x, y];
      app.setMenu(id);
    },
    menu: <ContextMenu app={app} id={id} point={() => point} choices={choices} />,
  };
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
        <view class="text-sm">{result.Err}</view>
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
        <view class="text-sm">{t("rover-windows-asleep-description")}</view>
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
          const menu = driveMenu(app, tabs, root);
          return (
            <view
              class="relative flex-col"
              onMenu={menu.open}
              onFiles={app.dropTarget(root.uri, () => app.visit(root.uri))}
              onMiddleClick={() => tabs.add(root)}
            >
              <SidebarItem
                icon={root.icon}
                label={label(root)}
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
            const menu = driveMenu(app, tabs, mount);
            const busy = () => removing().has(mount.uri);
            return (
              <view
                class="relative flex-col mb-2"
                onMenu={(x, y) => {
                  if (!busy()) menu.open(x, y);
                }}
              >
                <view class="items-center">
                  <view
                    class="grow min-w-0 flex-col"
                    onFiles={app.dropTarget(mount.uri, () => app.visit(mount.uri))}
                    onMiddleClick={() => !busy() && tabs.add(mount)}
                  >
                    <SidebarItem
                      icon={mount.icon}
                      label={mount.name}
                      selected={() => app.location() === mount.uri}
                      onClick={() => !busy() && app.visit(mount.uri)}
                    />
                  </view>
                  {mount.icon === "media-removable" && mount.action && <Remove mount={mount} />}
                </view>
                <Capacity mount={mount} />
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
