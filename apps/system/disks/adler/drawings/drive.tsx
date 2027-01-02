import { Icon, materials } from "@lantharos/kontur";
import type { DriveKind } from "../state/types.ts";

const { dark, edge, hole, metal, paper, shadow, shell } = materials;

const many = (count: number) => Array.from({ length: count }, (_, index) => index);

function Screw({ inset }: { inset: [number | null, number | null, number | null, number | null] }) {
  return <view class="absolute size-2 rounded-full" style={{ round: true, inset, background: dark }} />;
}

function Label({ lines = 2 }: { lines?: number }) {
  return (
    <view class="flex-col justify-center gap-1.5 px-2.5" style={{ grow: 1, radius: 4, background: paper }}>
      <view class="h-1.5 w-8 rounded-full bg-[#1b1b19]" />
      {many(lines).map((line) => (
        <view class="h-1 rounded-full bg-[#00000030]" style={{ width: line % 2 ? 26 : 44 }} />
      ))}
    </view>
  );
}

/** A stick that sits flat on the mainboard. */
function Nvme() {
  return (
    <view class="items-stretch" style={{ ...shell, width: 176, height: 58, radius: 5, background: hole }}>
      <view class="flex-col justify-between py-1" style={{ width: 7 }}>
        {many(10).map((pin) => (
          <view class="w-full h-[3px]" style={{ background: pin === 7 ? undefined : "#d9b25f" }} />
        ))}
      </view>
      <view class="grow items-stretch gap-1.5 py-2 pl-2 pr-4">
        <view class="shrink-0" style={{ width: 26, radius: 3, background: dark }} />
        <Label lines={1} />
        <view class="shrink-0" style={{ width: 26, radius: 3, background: dark }} />
      </view>
      <view
        class="absolute size-3.5 rounded-full"
        style={{ round: true, inset: [22, -7, null, null], background: metal, borderWidth: 3, borderColor: dark }}
      />
    </view>
  );
}

function Ssd() {
  return (
    <view class="items-stretch" style={{ ...shell, width: 146, height: 100, radius: 8, padding: [20, 16, 20, 16] }}>
      <Screw inset={[6, null, null, 6]} />
      <Screw inset={[6, 6, null, null]} />
      <Screw inset={[null, null, 6, 6]} />
      <Screw inset={[null, 6, 6, null]} />
      <Label lines={3} />
    </view>
  );
}

/** One with a spinning disc, opened to show it. */
function Spinning() {
  return (
    <view style={{ ...shell, width: 156, height: 108, radius: 8 }}>
      <Screw inset={[6, null, null, 6]} />
      <Screw inset={[6, 6, null, null]} />
      <Screw inset={[null, null, 6, 6]} />
      <Screw inset={[null, 6, 6, null]} />
      <view
        class="absolute rounded-full items-center justify-center"
        style={{ round: true, inset: [9, null, null, 16], width: 90, height: 90, background: metal }}
      >
        <view
          class="absolute rounded-full"
          style={{ round: true, width: 66, height: 66, borderWidth: 1, borderColor: dark }}
        />
        <view class="size-7 rounded-full" style={{ round: true, background: dark }} />
        <view class="absolute size-2.5 rounded-full" style={{ round: true, background: edge }} />
      </view>
      <view
        class="absolute rounded-full"
        style={{ inset: [56, null, null, 72], width: 62, height: 7, rotate: 24, background: paper, boxShadow: shadow }}
      />
      <view
        class="absolute size-5 rounded-full"
        style={{ round: true, inset: [67, null, null, 120], background: dark, borderWidth: 5, borderColor: paper }}
      />
    </view>
  );
}

function Usb() {
  return (
    <view class="items-center">
      <view class="flex-col justify-around items-center" style={{ width: 36, height: 36, radius: 3, background: metal, padding: [6, 0, 6, 0] }}>
        <view class="h-2 w-2.5" style={{ background: edge }} />
        <view class="h-2 w-2.5" style={{ background: edge }} />
      </view>
      <view class="items-center justify-end" style={{ ...shell, width: 122, height: 54, radius: 12, padding: [0, 12, 0, 0] }}>
        <view class="absolute size-2 rounded-full bg-accent" style={{ round: true, inset: [23, null, null, 14] }} />
        <view class="size-5 rounded-full bg-surface" style={{ round: true }} />
      </view>
    </view>
  );
}

function Card() {
  return (
    <view style={{ width: 86, height: 108 }}>
      <view class="absolute" style={{ ...shell, inset: [0, 0, 0, 0], radius: 8 }} />
      <view class="absolute gap-[3px] justify-center" style={{ inset: [8, 10, null, 10] }}>
        {many(7).map(() => (
          <view style={{ width: 6, height: 20, radius: 2, background: "#d9b25f" }} />
        ))}
      </view>
      <view class="absolute" style={{ inset: [38, 9, 9, 9] }}>
        <Label lines={2} />
      </view>
    </view>
  );
}

function Disc() {
  return (
    <view
      class="rounded-full items-center justify-center"
      style={{ round: true, width: 108, height: 108, background: metal, boxShadow: shadow }}
    >
      <view class="absolute rounded-full" style={{ round: true, width: 78, height: 78, borderWidth: 1, borderColor: dark }} />
      <view class="size-9 rounded-full" style={{ round: true, background: dark }} />
      <view class="absolute size-4 rounded-full bg-surface" style={{ round: true }} />
    </view>
  );
}

function Image() {
  return (
    <view
      class="items-center justify-center"
      style={{ width: 84, height: 108, radius: 10, background: paper, boxShadow: shadow }}
    >
      <Icon name="disc-3" size={42} color="#1b1b19" />
    </view>
  );
}

const pictures: Record<DriveKind, () => unknown> = {
  nvme: Nvme,
  ssd: Ssd,
  hdd: Spinning,
  usb: Usb,
  card: Card,
  optical: Disc,
  image: Image,
};

/** What a drive looks like when you hold it. */
export function DrivePicture({ kind, small }: { kind: DriveKind; small?: boolean }) {
  const Picture = pictures[kind] as typeof Nvme;
  const scale = small ? 0.7 : 1;
  return (
    <view class="shrink-0 items-center justify-center" style={{ width: 184 * scale, height: 108 * scale }}>
      <view class="shrink-0" style={{ scale }}>
        <Picture />
      </view>
    </view>
  );
}
