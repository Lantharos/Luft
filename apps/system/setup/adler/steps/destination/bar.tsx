import { createSignal, untrack } from "@lantharos/adler";
import { bytes, colors, Icon, Meter, t } from "@lantharos/kontur";
import { Mark } from "../../drawings/mark.tsx";
import { drive, erasing, luft, resize } from "./state.ts";

const HEIGHT = 96;
const GAP = 6;

function Windows({ width }: { width: () => number }) {
  const { name, used } = drive().windows!;
  const size = () => drive().size - luft();
  return (
    <view
      class="shrink-0 flex-col justify-between rounded-row bg-control px-4 pt-3 pb-4 overflow-hidden"
      style={() => ({ width: width(), height: HEIGHT })}
    >
      <view class="items-center gap-3">
        <Icon name="windows" size={20} />
        <view class="min-w-0 flex-col">
          <view class="text-body font-semibold truncate">{name}</view>
          <view class="text-caption text-muted tabular-nums truncate">{() => bytes(size())}</view>
        </view>
      </view>
      <view class="h-1.5">
        <Meter label={name} fraction={() => used / size()} />
      </view>
    </view>
  );
}

function Luft() {
  return (
    <view class="grow min-w-0 items-center gap-3 rounded-row px-4 overflow-hidden bg-accent" style={{ height: HEIGHT }}>
      <Mark height={30} ink={colors.accentText} />
      <view class="min-w-0 flex-col" style={{ color: colors.accentText }}>
        <view class="text-body font-semibold">Luft</view>
        <view class="text-caption tabular-nums truncate" style={{ opacity: 0.7 }}>
          {() => bytes(luft())}
        </view>
      </view>
    </view>
  );
}

/** The picked drive from end to end, and who gets how much of it. */
export function Bar() {
  const [width, measure] = createSignal(0);
  const room = () => width() - GAP;
  const windows = () => Math.round((room() * (drive().size - luft())) / drive().size);
  let held = 0;
  return (
    <view class="w-full" style={{ gap: GAP, height: HEIGHT }} onLayout={measure}>
      {() => width() > 0 && !erasing() && <Windows width={windows} />}
      <Luft />
      {() =>
        width() > 0 &&
        !erasing() && (
          <view
            class="absolute items-center justify-center"
            style={() => ({ inset: [0, null, null, 0], x: windows() + GAP / 2 - 12, width: 24, height: HEIGHT })}
            accessibility={() => ({ role: "slider", label: t("setup-destination-share"), value: bytes(luft()) })}
            onClick={() => {}}
            onDrag={{
              start: () => {
                held = untrack(luft);
              },
              move: (x) => resize(held - (x / untrack(room)) * untrack(drive).size),
              end: () => {},
            }}
          >
            <view class="w-[7px] h-11 rounded-full" style={{ background: colors.text, borderWidth: 1, borderColor: colors.surface }} />
          </view>
        )
      }
    </view>
  );
}
