import type { Accessor, Child } from "@lantharos/adler";
import { bytes, colors, Icon, Meter, t } from "@lantharos/kontur";
import type { Drive, WindowsVolume } from "../../commands.ts";
import { Mark } from "../../drawings/mark.tsx";
import { box } from "../../state/install.ts";

export const HEIGHT = 96;
/** The narrowest a piece can be and still say what it is. */
const NAMED = 92;

export const windowsName = (windows: WindowsVolume) => windows.version ?? "Windows";

/** What’s on a drive, in as few words as possible. */
export function contents({ windows, linux, partitions }: Drive) {
  const systems = [...(windows ? [windowsName(windows)] : []), ...linux];
  if (systems.length) return systems.join(", ");
  return partitions ? t("setup-drive-parts", { count: partitions }) : t("setup-drive-empty");
}

interface PieceProps {
  width?: Accessor<number>;
}

interface WindowsProps extends PieceProps {
  windows: WindowsVolume;
  size: Accessor<number>;
  /** What keeps Windows from making room. */
  children?: Child;
}

export function Windows({ windows, size, width, children }: WindowsProps) {
  const name = windowsName(windows);
  return (
    <view
      class="flex-col justify-between rounded-row bg-control px-4 pt-3 pb-4 overflow-hidden"
      style={() => ({ width: width?.(), grow: width ? 0 : 1, shrink: 0, height: HEIGHT })}
    >
      <view class="items-center gap-3">
        <Icon name="windows" size={20} />
        <view class="grow min-w-0 flex-col">
          <view class="text-body font-semibold truncate">{name}</view>
          <view class="text-caption text-muted tabular-nums truncate">{() => bytes(size())}</view>
        </view>
        {children}
      </view>
      <view class="h-1.5">
        <Meter label={name} fraction={() => windows.used / size()} />
      </view>
    </view>
  );
}

interface LuftProps extends PieceProps {
  size: Accessor<number>;
}

export function Luft({ size, width }: LuftProps) {
  const named = () => !width || width() >= NAMED;
  return (
    <view
      class="min-w-0 items-center gap-3 rounded-row overflow-hidden bg-accent"
      style={() => ({
        width: width?.(),
        grow: width ? 0 : 1,
        shrink: width ? 0 : 1,
        height: HEIGHT,
        padding: named() ? [0, 16, 0, 16] : undefined,
        justify: named() ? "start" : "center",
      })}
    >
      <Mark height={30} ink={colors.accentText} />
      {() =>
        named() && (
          <view class="min-w-0 flex-col" style={{ color: colors.accentText }}>
            <view class="text-body font-semibold">Luft</view>
            <view class="text-caption tabular-nums truncate" style={{ opacity: 0.7 }}>
              {() => bytes(size())}
            </view>
          </view>
        )
      }
      {() =>
        box() && (
          <view
            class="absolute items-center gap-1.5"
            style={{ inset: [null, 14, 12, null], color: colors.accentText }}
            accessibility={{ role: "label", label: t("setup-box-unpacked", { size: bytes(box()!.bytes) }) }}
          >
            <Icon name="package-open" size={15} color={colors.accentText} />
            <view class="text-caption tabular-nums">{bytes(box()!.bytes)}</view>
          </view>
        )
      }
    </view>
  );
}

interface FreeProps {
  size: number;
  width: Accessor<number>;
  onClick: () => void;
}

/** Free space Luft could go in instead. */
export function Free({ size, width, onClick }: FreeProps) {
  const label = t("setup-destination-free-space", { size: bytes(size) });
  return (
    <view
      class="shrink-0 flex-col justify-center rounded-row bg-raised overflow-hidden"
      style={() => ({
        width: width(),
        height: HEIGHT,
        padding: [0, 14, 0, 14],
        hover: { background: colors.hover },
        pressed: { background: colors.selected },
      })}
      accessibility={{ role: "radio", label, checked: false }}
      onClick={onClick}
    >
      {() =>
        width() >= NAMED ? (
          <>
            <view class="text-body font-semibold truncate">{t("setup-destination-free")}</view>
            <view class="text-caption text-muted tabular-nums truncate">{bytes(size)}</view>
          </>
        ) : (
          <view class="absolute inset-0 items-center justify-center">
            <Icon name="plus" size={16} color={colors.muted} />
          </view>
        )
      }
    </view>
  );
}

interface TakenProps {
  size: number;
  width: Accessor<number>;
}

/** What stays as it is. */
export function Taken({ size, width }: TakenProps) {
  return (
    <view
      class="shrink-0 items-center justify-center rounded-row bg-control overflow-hidden"
      style={() => ({ width: width(), height: HEIGHT })}
    >
      {() => width() >= NAMED && <view class="text-caption text-muted tabular-nums">{bytes(size)}</view>}
    </view>
  );
}
