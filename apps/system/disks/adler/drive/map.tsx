import { createMemo, createSignal } from "@lantharos/adler";
import { bytes, colors, createTooltip, Icon, t } from "@luft/kontur";
import { freeOn, isLocked, segmentKey, segmentName, usedShare } from "../format.ts";
import { drive, openSegment, segment } from "../state/drives.ts";
import type { Drive, Segment } from "../state/types.ts";
import { fit, type Placed } from "./fit.ts";
import { toneOf } from "./tones.ts";

const HEIGHT = 156;
const GAP = 4;
const SLIVER = 16;
const LABELLED = 84;
/** How far the part that’s looked at reaches down to what’s said about it. */
export const STEM = 8;

function Piece({ of, part, at }: { of: Drive; part: Segment; at: () => Placed }) {
  const tone = toneOf(of, part);
  const volume = part.kind === "volume" ? part : null;
  const share = volume && usedShare(volume);
  const room = volume ? freeOn(volume) : part.size;
  const selected = () => segmentKey(segment()) === segmentKey(part);
  const { hover, tooltip } = createTooltip(
    t("disks-segment.tooltip", { name: segmentName(part), size: bytes(part.size) }),
  );
  return (
    <view
      class="absolute top-0 group"
      style={() => ({ width: at().width, height: HEIGHT, x: at().left, settle: "smooth" })}
      accessibility={() => ({
        role: "radio",
        label: t("disks-segment", { name: segmentName(part), size: bytes(part.size) }),
        checked: selected(),
      })}
      onHover={hover}
      onClick={() => openSegment(part)}
    >
      <view
        class="absolute inset-0 rounded-row overflow-hidden"
        style={() =>
          tone
            ? {}
            : { background: selected() ? colors.selected : colors.raised, groupHover: selected() ? undefined : { background: colors.hover } }
        }
      >
        {tone && (
          <view
            class="absolute inset-0"
            style={() => ({ background: tone, opacity: selected() ? 0.26 : 0.17, groupHover: { opacity: selected() ? 0.26 : 0.22 } })}
          />
        )}
        {tone && share !== null && (
          <view
            class="absolute left-0 right-0 bottom-0"
            style={() => ({ height: `${share * 100}%`, background: tone, opacity: selected() ? 0.38 : 0.24, settle: "smooth" })}
          />
        )}
      </view>
      {() =>
        at().width >= LABELLED && (
          <view class="absolute inset-0 flex-col justify-between px-3.5 py-3">
            <view class="items-center gap-1.5">
              <view class="min-w-0 text-body font-semibold truncate">{volume ? segmentName(part) : ""}</view>
              {volume?.encryption && <Icon name="lock" size={13} />}
            </view>
            <view class="text-caption truncate" style={{ color: volume ? colors.text : colors.muted }}>
              {volume && isLocked(volume)
                ? bytes(part.size)
                : t("disks-free", { size: bytes(room ?? part.size) })}
            </view>
          </view>
        )
      }
      {() =>
        selected() && (
          <view
            class="absolute items-center justify-center overflow-hidden"
            style={{ inset: [HEIGHT, 0, null, 0], height: STEM }}
          >
            <view class="shrink-0 bg-raised" style={{ width: 16, height: 16, rotate: 45, radius: 3, y: 7 }} />
          </view>
        )
      }
      {tooltip}
    </view>
  );
}

/** A drive from end to end, with its partitions to scale and filled as far as they’re used. */
export function DriveMap() {
  const [width, resize] = createSignal(0);
  const placed = createMemo(() => fit(drive()!.segments.map(({ size }) => size), width(), GAP, SLIVER).placed);
  return (
    <view
      class="shrink-0"
      style={{ height: HEIGHT + STEM }}
      onLayout={resize}
      focusGroup
      accessibility={{ role: "group", label: t("disks-partitions") }}
    >
      {() => {
        const shown = drive()!;
        return shown.segments.map((part, index) => (
          <Piece of={shown} part={part} at={() => placed()[index] ?? { left: 0, width: 0 }} />
        ));
      }}
    </view>
  );
}
