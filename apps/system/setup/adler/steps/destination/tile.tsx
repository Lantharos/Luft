import type { Accessor } from "@lantharos/adler";
import { bytes, colors, picked as tint, t } from "@lantharos/kontur";
import { DrivePicture } from "../../../../disks/adler/drawings/drive.tsx";
import type { Drive } from "../../commands.ts";
import { drive, pick } from "../../state/destination.ts";
import { contents } from "./pieces.tsx";

const WHY = {
  running: "setup-drive-running",
  "read-only": "setup-drive-read-only",
  "too-small": "setup-drive-too-small",
} as const;

interface DriveTileProps {
  it: Drive;
  width: Accessor<number>;
}

/** One of the computer’s drives, to pick unless Luft can’t go on it. */
export function DriveTile({ it, width }: DriveTileProps) {
  const selected = () => drive()?.block === it.block;
  const off = !!it.blocked;
  return (
    <view
      class="shrink-0 flex-col items-center rounded-row"
      style={() => ({
        width: width(),
        padding: [18, 12, 14, 12],
        gap: 14,
        opacity: off ? 0.5 : 1,
        background: selected() && !off ? tint() : colors.raised,
        hover: selected() || off ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "radio", label: it.name, checked: selected(), disabled: off })}
      onClick={() => !off && pick(it.block)}
    >
      <DrivePicture kind={it.kind} small />
      <view class="w-full flex-col items-center">
        <view class="text-body font-semibold truncate">{it.name}</view>
        <view class="text-caption text-muted truncate">
          {[bytes(it.size), it.blocked ? t(WHY[it.blocked]) : contents(it)].join(" · ")}
        </view>
      </view>
    </view>
  );
}
