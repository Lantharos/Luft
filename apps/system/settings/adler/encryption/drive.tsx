import type { Child } from "@lantharos/adler";
import { colors, materials } from "@lantharos/kontur";

const { dark, shell } = materials;

function Padlock({ locked }: { locked: boolean }) {
  const metal = locked ? colors.accent : dark;
  return (
    <view class="w-10 h-[52px] flex-col items-center justify-end">
      <view
        class="absolute overflow-hidden"
        style={{ inset: [0, null, null, 7], width: 26, height: 24, y: locked ? 0 : -7 }}
      >
        <view
          style={{ width: 26, height: 40, radius: 13, round: true, borderWidth: 5, borderColor: metal }}
        />
      </view>
      <view
        class="w-10 h-8 rounded-small items-center justify-center"
        style={{ background: metal }}
      >
        <view
          class="w-1 h-2.5 rounded-full"
          style={{ background: locked ? colors.accentText : colors.text }}
        />
      </view>
    </view>
  );
}

interface DriveProps {
  locked: boolean;
  /** What its label says. */
  children: Child;
}

/** The drive in this computer, with a padlock on it. */
export function Drive({ locked, children }: DriveProps) {
  return (
    <view class="items-stretch gap-3 rounded-row p-3" style={{ ...shell, minHeight: 124 }}>
      <view class="flex-col justify-between w-2.5">
        {Array.from({ length: 13 }, (_, i) => (
          <view class="w-full h-1" style={{ background: i === 9 ? undefined : colors.accent }} />
        ))}
      </view>
      <view class="w-[92px] shrink-0 rounded-small bg-recess items-center justify-center">
        <Padlock locked={locked} />
      </view>
      <view class="grow w-0 rounded-small bg-recess overflow-hidden items-center">
        {children}
      </view>
      <view class="w-3 flex-col justify-center">
        <view class="absolute size-6 rounded-full bg-surface" style={{ round: true, inset: [null, -24, null, null] }} />
      </view>
    </view>
  );
}
