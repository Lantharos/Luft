import { SavedServers } from "./server.tsx";
import { CloudDrives } from "../connections/index.tsx";
import { feed, post, open } from "@lantharos/adler";
import { IconButton, NavItem, Scroll, Search, colors, t } from "@luft/porcelain";
import { type Browser, type Place, label } from "../model.ts";
import { pins, type Pin } from "./address.tsx";
import type { Tabs } from "./tabs.tsx";

interface Device extends Place {
  used: number | null;
  free: string | null;
  total: string | null;
  unmount: boolean;
}

const devices = feed<Device[]>("rover.devices");
export function Sidebar({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const recent = { uri: "recent:///", name: t("rover-place-recent"), icon: "document-open-recent" };
  const item = (place: Place | Pin) => {
    const file = "directory" in place && !place.directory;
    return (
      <view
        class="flex-col"
        onFiles={file ? undefined : app.dropTarget(place.uri, () => app.visit(place.uri))}
        onMiddleClick={() => (file ? open(place.uri) : tabs.add(place))}
      >
        <NavItem
          icon={("look" in place && place.look?.icon) || place.icon}
          label={label(place)}
          selected={() => app.location() === place.uri}
          onClick={() => (file ? open(place.uri) : app.visit(place.uri))}
        />
      </view>
    );
  };
  return (
    <>
      <Search value={app.query} onChange={app.search} placeholder={t("rover-filter-folder")} />
      <Scroll>
        {() =>
          app.places()?.map((place) => (
            <view
              class="flex-col"
              style={{ margin: [place.icon === "drive-harddisk" ? 15 : place.icon === "user-trash" ? 8 : 0, 0, 0, 0] }}
            >
              {place.icon === "user-trash" &&
                pins()?.map((pin) => (
                  <view class="items-center">
                    <view class="grow min-w-0 flex-col">{item(pin)}</view>
                    <IconButton
                      icon="x"
                      label={t("rover-sidebar-remove-named", { name: pin.name })}
                      onClick={() => post("rover.pin", pin.uri)}
                    />
                  </view>
                ))}
              {item(place)}
              {place.icon === "user-home" && <view class="flex-col mb-2">{item(recent)}</view>}
            </view>
          ))
        }
        {() =>
          devices()?.map((mount) => (
            <view class="flex-col mb-2">
              <view class="items-center">
                <view
                  class="grow min-w-0 flex-col"
                  onFiles={app.dropTarget(mount.uri, () => app.visit(mount.uri))}
                  onMiddleClick={() => tabs.add(mount)}
                >
                  <NavItem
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
                  accessibility={{ role: "label", label: t("rover-drive-summary", { free: mount.free, total: mount.total }) }}
                >
                  <view class="rounded-full" style={{ width: `${mount.used * 100}%`, background: colors.muted }} />
                </view>
              )}
            </view>
          ))
        }
        <SavedServers active={app.location} />
        <CloudDrives app={app} />
      </Scroll>
    </>
  );
}
