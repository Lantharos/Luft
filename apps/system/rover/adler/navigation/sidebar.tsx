import { ContextMenu } from "../actions.tsx";
import { SavedServers } from "./server.tsx";
import { CloudDrives } from "../connections/index.tsx";
import { close, show, uri } from "../connections/state.tsx";
import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { Button, Dialog, IconButton, SidebarItem, Sidebar as Navigation, Spinner, colors, t } from "@luft/porcelain";
import { type Browser, type Place, label } from "../model.ts";
import { Places } from "./places.tsx";
import type { Tabs } from "./tabs.tsx";

interface Device extends Place {
  used: number | null;
  free: string | null;
  total: string | null;
  unmount: boolean;
}

const devices = feed<Device[]>("rover.devices");
function driveMenu(app: Browser, tabs: Tabs, drive: Place) {
  const id = "drive:" + drive.uri;
  let point: [number, number] = [0, 0];
  const choices = () => [
    { label: t("rover-place-open-in-new-tab"), icon: "windows", run: () => tabs.add(drive) },
    { label: t("rover-menu-explore-space"), icon: "drive-harddisk", run: () => post("rover.space", drive.uri) },
    { label: t("rover-menu-properties"), icon: "info", run: () => app.ask({ type: "drive", drive }) },
  ];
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

function WindowsDrives({ app }: { app: Browser }) {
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
    if ("Ok" in result) return untrack(() => app.visit(uri(result.Ok)));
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
        {() =>
          devices()?.map((mount) => {
            const menu = mount.uri.startsWith("file:") ? driveMenu(app, tabs, mount) : undefined;
            return (
              <view class="relative flex-col mb-2" onMenu={menu?.open}>
                <view class="items-center">
                  <view
                    class="grow min-w-0 flex-col"
                    onFiles={app.dropTarget(mount.uri, () => app.visit(mount.uri))}
                    onMiddleClick={() => tabs.add(mount)}
                  >
                    <SidebarItem
                      icon={mount.icon}
                      label={mount.name}
                      selected={() => app.location() === mount.uri}
                      onClick={() => app.visit(mount.uri)}
                    />
                  </view>
                  {mount.unmount && (
                    <IconButton
                      icon="media-eject"
                      label={t("rover-drive-unmount-named", { name: mount.name })}
                      onClick={() => post("rover.unmount", mount.uri)}
                    />
                  )}
                </view>
                {mount.used !== null && mount.free && mount.total && (
                  <view
                    class="h-1 bg-selected rounded-full ml-[43px] mr-4"
                    accessibility={{
                      role: "label",
                      label: t("rover-drive-summary", { free: mount.free, total: mount.total }),
                    }}
                  >
                    <view class="rounded-full" style={{ width: `${mount.used * 100}%`, background: colors.accent }} />
                  </view>
                )}
                {menu?.menu}
              </view>
            );
          })
        }
        <WindowsDrives app={app} />
        <SavedServers active={app.location} />
        <CloudDrives app={app} />
      </view>
    </Navigation>
  );
}
