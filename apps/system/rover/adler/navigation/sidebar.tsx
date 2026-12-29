import { SavedServers } from "./server.tsx";
import { CloudDrives } from "../connections/index.tsx";
import { feed, post } from "@lantharos/adler";
import { IconButton, SidebarItem, Sidebar as Navigation, colors, t } from "@luft/porcelain";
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
export function Sidebar({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <Navigation value={app.query} onChange={app.search} placeholder={t("rover-filter-folder")}>
      <Places app={app} tabs={tabs} />
      <view class="flex-col shrink-0 pt-3">
        {() => {
          const root = app.places()?.find((place) => place.icon === "drive-harddisk");
          return (
            root && (
              <view
                class="flex-col"
                onFiles={app.dropTarget(root.uri, () => app.visit(root.uri))}
                onMiddleClick={() => tabs.add(root)}
              >
                <SidebarItem
                  icon={root.icon}
                  label={label(root)}
                  selected={() => app.location() === root.uri}
                  onClick={() => app.visit(root.uri)}
                />
              </view>
            )
          );
        }}
        {() =>
          devices()?.map((mount) => (
            <view class="flex-col mb-2">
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
            </view>
          ))
        }
        <SavedServers active={app.location} />
        <CloudDrives app={app} />
      </view>
    </Navigation>
  );
}
