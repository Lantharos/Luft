import { tone, type Child, type Color } from "@lantharos/adler";
import { colors, createContextMenu, Icon, materials, Tiles } from "@luft/kontur";
import { label, type Browser, type Place } from "../model.ts";
import { capacity, devices, driveMenu, Remove, type Device } from "../sidebar/index.tsx";
import type { Tabs } from "../navigation/tabs.tsx";

const HEIGHT = 76;
const FULL: Color = { light: "#d8483d33", dark: "#e4655a3d" };

/** The connector an SSD slides in by. */
function Pins() {
  return (
    <view class="flex-col justify-between w-2 shrink-0">
      {Array.from({ length: 9 }, (_, i) => (
        <view class="w-full h-1" style={{ background: i === 6 ? undefined : colors.accent }} />
      ))}
    </view>
  );
}

/** The part of a USB stick that goes into the computer. */
function Plug() {
  return (
    <view
      class="shrink-0 flex-col items-center justify-center gap-2"
      style={{ width: 30, margin: [12, 0, 12, 0], background: materials.metal, radius: 3 }}
    >
      <view class="size-1.5" style={{ background: materials.edge }} />
      <view class="size-1.5" style={{ background: materials.edge }} />
    </view>
  );
}

interface CaseProps {
  drive: Place | Device;
  children: Child;
}

function Case({ drive, children }: CaseProps) {
  const body = { ...materials.shell, height: HEIGHT };
  if (drive.icon === "drive-harddisk")
    return (
      <view class="grow items-stretch gap-2.5 p-2.5 rounded-row" style={body}>
        <Pins />
        {children}
        <view class="w-2" />
        <view class="absolute size-4 rounded-full bg-surface" style={{ round: true, inset: [30, -8, null, null] }} />
      </view>
    );
  if (drive.icon === "media-removable")
    return (
      <view class="grow items-stretch" style={{ height: HEIGHT }}>
        <Plug />
        <view class="grow items-stretch p-2.5 rounded-row" style={materials.shell}>
          {children}
        </view>
      </view>
    );
  return (
    <view class="grow items-stretch p-2.5 rounded-row" style={body}>
      {children}
    </view>
  );
}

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
      <Case drive={drive}>
        <view class="grow w-0 items-center gap-3 px-3.5 rounded-small bg-recess overflow-hidden">
          <view
            class="absolute left-0 top-0 bottom-0"
            style={() => ({
              width: `${(space()?.fraction ?? 0) * 100}%`,
              background: space()?.low ? FULL : tone(colors.accent) + "30",
              settle: "smooth",
            })}
          />
          <view class="absolute inset-0" style={{ groupHover: { background: colors.hover } }} />
          {!/^(drive-harddisk|media-removable)$/.test(drive.icon) && (
            <Icon name={drive.icon} size={20} color={colors.soft} />
          )}
          <view class="grow min-w-0 flex-col gap-0.5">
            <view class="text-body font-semibold truncate">{name}</view>
            {() =>
              space() && (
                <view class="text-caption truncate" style={{ color: colors.soft }}>
                  {space()!.label}
                </view>
              )
            }
          </view>
          {device?.icon === "media-removable" && device.action && <Remove mount={device} />}
        </view>
      </Case>
      {menu}
    </view>
  );
}

/** This computer’s drive and everything plugged into it. */
export function Drives({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return () => {
    const computer = app.places()?.find(({ icon }) => icon === "drive-harddisk");
    const tiles = [...(computer ? [computer] : []), ...(devices() ?? [])].map((drive) => (
      <Drive app={app} tabs={tabs} drive={drive} />
    ));
    const alone = tiles.length % 2 ? tiles.splice(0, 1) : [];
    return (
      <view class="flex-col gap-2">
        {alone.length > 0 && <Tiles columns={1}>{alone}</Tiles>}
        {tiles.length > 0 && <Tiles fill>{tiles}</Tiles>}
      </view>
    );
  };
}
