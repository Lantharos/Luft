import { FindButton } from "./search.tsx";
import { createSignal, feed, post } from "@lantharos/adler";
import { Button, Dialog, IconButton, NavItem, Scroll, Search, TextField, colors, t } from "@luft/porcelain";
import { type Browser, type Place, label } from "../model.ts";
import { pins } from "./address.tsx";
import type { Tabs } from "./tabs.tsx";

interface Device extends Place {
  used: number | null;
  free: string | null;
  total: string | null;
  unmount: boolean;
}

const devices = feed<Device[]>("rover.devices");
const [connecting, connect] = createSignal(false);

export function ServerDialog({ app }: { app: Browser }) {
  const [address, setAddress] = createSignal("");
  function submit() {
    if (!address().includes("://")) return;
    connect(false);
    post("rover.address", [app.location(), address().trim()]);
  }
  return (
    <Dialog
      title={t("rover-connect-title")}
      onClose={() => connect(false)}
      actions={
        <>
          <Button label={t("rover-cancel")} onClick={() => connect(false)} />
          <Button primary label={t("rover-connect")} disabled={() => !address().includes("://")} onClick={submit} />
        </>
      }
    >
      <view class="shrink-0">
        <TextField
          label={t("rover-connect-address")}
          placeholder={t("rover-connect-address-example")}
          value={address}
          onChange={setAddress}
          autoFocus
          onSubmit={submit}
        />
      </view>
      <view class="text-muted text-sm">{t("rover-connect-protocols")}</view>
    </Dialog>
  );
}

export const serverOpen = connecting;

export function Sidebar({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const recent = { uri: "recent:///", name: t("rover-place-recent"), icon: "document-open-recent" };
  const item = (place: Place) => (
    <view class="flex-col" onMiddleClick={() => tabs.add(place)}>
      <NavItem
        icon={place.icon}
        label={label(place)}
        selected={() => app.location() === place.uri}
        onClick={() => app.visit(place.uri)}
      />
    </view>
  );
  return (
    <>
      <view class="gap-1 shrink-0">
        <view class="flex-col grow w-0 min-w-0">
          <Search value={app.query} onChange={app.search} placeholder={t("rover-filter-folder")} />
        </view>
        <FindButton app={app} />
      </view>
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
                <view class="grow min-w-0 flex-col" onMiddleClick={() => tabs.add(mount)}>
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
      </Scroll>
      <NavItem icon="network-server" label={t("rover-connect-to-server")} onClick={() => connect(true)} />
    </>
  );
}
