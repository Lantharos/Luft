import { tone, type Child, type Color } from "@lantharos/adler";
import { colors, Icon, materials } from "@luft/kontur";
import type { capacity } from "../sidebar/index.tsx";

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
  icon: string;
  children: Child;
}

function Case({ icon, children }: CaseProps) {
  const body = { ...materials.shell, height: HEIGHT };
  if (icon === "drive-harddisk")
    return (
      <view class="grow items-stretch gap-2.5 p-2.5 rounded-row" style={body}>
        <Pins />
        {children}
        <view class="w-2" />
        <view class="absolute size-4 rounded-full bg-surface" style={{ round: true, inset: [30, -8, null, null] }} />
      </view>
    );
  if (icon === "media-removable")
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

interface DriveProps {
  icon: string;
  name: string;
  detail?: () => string | undefined;
  space: () => ReturnType<typeof capacity>;
  trailing?: Child;
}

/** A drive with its name on the label, which fills up as the drive does. */
export function DrivePicture({ icon, name, detail, space, trailing }: DriveProps) {
  return (
    <Case icon={icon}>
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
        {!/^(drive-harddisk|media-removable)$/.test(icon) && <Icon name={icon} size={20} color={colors.soft} />}
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="text-body font-semibold truncate">{name}</view>
          {() =>
            detail?.() && (
              <view class="text-caption truncate" style={{ color: colors.soft }}>
                {detail()}
              </view>
            )
          }
        </view>
        {trailing}
      </view>
    </Case>
  );
}
