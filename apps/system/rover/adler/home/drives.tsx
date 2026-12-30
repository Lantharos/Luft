import { createContextMenu, Tiles } from "@luft/kontur";
import { label, type Browser, type Place } from "../model.ts";
import { capacity, devices, driveMenu, isUnlocked, Remove, type Device } from "../sidebar/index.tsx";
import type { Tabs } from "../navigation/tabs.tsx";
import { DrivePicture } from "./drive.tsx";

function Drive({ app, tabs, drive }: { app: Browser; tabs: Tabs; drive: Place | Device }) {
  const device = "space" in drive ? drive : undefined;
  const { onMenu, menu } = createContextMenu(() => driveMenu(app, tabs, drive));
  const name = device?.name ?? label(drive);
  const space = () => capacity(device);
  return (
    <view
      class="grow group"
      accessibility={() => ({ role: "button", label: name, value: space()?.label })}
      onClick={() => app.visit(drive.uri)}
      onMiddleClick={() => tabs.add(drive)}
      onMenu={onMenu}
      onFiles={app.dropTarget(drive.uri, () => app.visit(drive.uri))}
    >
      <DrivePicture
        icon={drive.icon}
        name={name}
        detail={() => space()?.label}
        space={space}
        trailing={device?.icon === "media-removable" && device.action && <Remove mount={device} />}
      />
      {menu}
    </view>
  );
}

/** This computer’s drive and everything plugged into it. */
export function Drives({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return () => {
    const computer = app.places()?.find(({ icon }) => icon === "drive-harddisk");
    const tiles = [...(computer ? [computer] : []), ...(devices() ?? []).filter((mount) => !isUnlocked(mount))].map(
      (drive) => <Drive app={app} tabs={tabs} drive={drive} />,
    );
    const alone = tiles.length % 2 ? tiles.splice(0, 1) : [];
    return (
      <view class="flex-col gap-2">
        {alone.length > 0 && <Tiles columns={1}>{alone}</Tiles>}
        {tiles.length > 0 && <Tiles fill>{tiles}</Tiles>}
      </view>
    );
  };
}
