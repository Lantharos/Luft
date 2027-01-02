import { after, copyText, createEffect, createSignal, onCleanup, untrack, type Child } from "@lantharos/adler";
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
import {
  detach as detachDrive,
  devices,
  disksInstalled,
  exploreSpace,
  forgetServer,
  keepServer,
  manageDrive,
  openWindows,
  places,
  quotas,
  servers,
  systemSpace,
  windows,
  type Device,
  type Place,
  type Removal,
  type WindowsDrive,
} from "../commands.ts";
import { holding, quota } from "../connections/drives.tsx";
import { CloudDrives } from "../connections/index.ts";
import { lockFolder, openFolderItems } from "../encryption/index.ts";
import { path, uri, label } from "../folder/entries.ts";
import type { Browser } from "../model.ts";
import { keptAt, name as addressName } from "../navigation/servers/state.tsx";
import type { Tabs } from "../navigation/tabs.tsx";
import { Places } from "./places.tsx";

const NEARLY_FULL = 0.9;

/** An encrypted folder that’s open, which mounts like a drive does. */
const isUnlocked = (place: Place) => place.icon === "lock-open";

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

export function capacity(mount?: Device) {
  if (mount?.icon === "cloud") return quota(quotas()?.[mount.uri]);
  const space = mount ? mount.space : systemSpace();
  if (!space) return;
  const { fraction, free, total } = space;
  return { fraction, total, label: t("rover-drive-summary", { free, total }), low: fraction >= NEARLY_FULL };
}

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

async function detach({ uri }: Device) {
  if (removing().has(uri)) return;
  update((all) => new Set(all).add(uri));
  try {
    await detachDrive(uri);
  } finally {
    update((all) => new Set([...all].filter((other) => other !== uri)));
  }
}

const removals = {
  disconnect: "rover-network-disconnect",
  eject: "rover-drive-eject",
  unmount: "rover-drive-unmount",
} as const;
const removalOf = (action: Removal, name: string) => t(`${removals[action]}-named`, { name });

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
        label={removalOf(mount.action!, mount.name)}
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
    if (disksInstalled()) {
      about.push({
        label: t("rover-menu-explore-space"),
        icon: "chart-pie",
        onClick: () => exploreSpace(drive.uri),
      });
      if (!("disk" in drive) || drive.disk)
        about.push({
          label: t("rover-drive-manage"),
          icon: "drive-harddisk",
          onClick: () => manageDrive(drive.uri),
        });
    }
    about.push({ label: t("rover-menu-properties"), icon: "info", onClick: () => app.ask({ type: "drive", drive }) });
    groups.push(about);
  }
  if (drive.icon === "server") {
    const kept = keptAt(drive.uri);
    groups.push([
      kept
        ? { label: t("rover-menu-remove-from-sidebar"), icon: "minus", onClick: () => forgetServer(kept.uri, true) }
        : { label: t("rover-connect-keep"), icon: "bookmark", onClick: () => keepServer(drive.uri) },
    ]);
  }
  if ("action" in drive && drive.action)
    groups.push([{ label: t(removals[drive.action]), icon: "media-eject", onClick: () => detach(drive) }]);
  return groups;
}

function WindowsDrives({ visit }: { visit: (uri: string) => void }) {
  const [pending, setPending] = createSignal<ReadonlySet<string>>(new Set());
  async function open({ device, hibernated, name }: WindowsDrive) {
    setPending((all) => new Set(all).add(device));
    try {
      visit(uri(await openWindows(device, hibernated)));
    } catch (error) {
      showMessage(t("rover-windows-failed", { name }), (error as Error).message);
    } finally {
      setPending((all) => new Set([...all].filter((other) => other !== device)));
    }
  }
  function request(drive: WindowsDrive) {
    if (pending().has(drive.device)) return;
    if (!drive.hibernated) return void open(drive);
    openDialog((close) => (
      <ConfirmDialog
        title={t("rover-windows-asleep-title")}
        detail={t("rover-windows-asleep-description")}
        confirm={t("rover-windows-open-read-only")}
        destructive={false}
        onConfirm={() => {
          close();
          void open(drive);
        }}
        onClose={close}
      />
    ));
  }
  return () =>
    windows()?.map((drive) => (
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
    const kept = servers().saved.map(({ uri }) => {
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
  let around: Device | undefined;
  createEffect(() => {
    const here = app.location();
    const mounts = devices();
    if (!mounts) return;
    const gone = around && contains(around.uri, here) && !mounts.some(({ uri }) => uri === around!.uri);
    around = mounts.find(({ uri }) => contains(uri, here));
    const home = gone && places().find((place) => place.icon === "user-home");
    if (home) untrack(() => app.visit(home.uri));
  });
  return (
    <Navigation search={{ label: t("rover-filter-folder"), value: app.query, onChange: app.search }}>
      <Places app={app} tabs={tabs} />
      <view class="flex-col shrink-0 pt-3">
        {() => {
          const root = places().find((place) => place.icon === "drive-harddisk");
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
