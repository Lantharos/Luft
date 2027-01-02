import { after, createEffect, createMemo, createSignal, onCleanup, type Accessor } from "@lantharos/adler";
import { displaysOn } from "@lantharos/adler/shell";
import { colors } from "@lantharos/kontur";
import { read } from "../../shared/controls";
import { hour12, hourCycle } from "./time";
import { wallTime } from "./wall";

const WIDE = 480;

/** The time, moving on every second or every minute, and only while a screen is on. */
export function ticker() {
  const [now, setNow] = createSignal(Date.now());
  createEffect(() => {
    if (!displaysOn()) return;
    const step = read("interface.clock-show-seconds") ? 1000 : 60000;
    let stop: () => void;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      stop = after(step - (time % step), tick);
    };
    tick();
    onCleanup(() => stop());
  });
  return now;
}

function Dial({ hands }: { hands: Accessor<{ hour: number; minute: number }> }) {
  const hand = (angle: () => number, length: number, width: number) => (
    <view class="absolute inset-0 flex-col items-center" style={() => ({ rotate: angle() })}>
      <view class="rounded-full bg-text" style={{ width, height: length + 3, margin: [43 - length, 0, 0, 0] }} />
    </view>
  );
  return (
    <view class="size-[86px] rounded-full bg-surface shrink-0 items-center justify-center">
      {Array.from({ length: 12 }, (_, i) => (
        <view class="absolute inset-0 flex-col items-center" style={{ rotate: 30 * i }}>
          <view class="w-0.5 h-[5px] mt-1 rounded-full" style={{ background: i % 3 === 0 ? colors.text : colors.muted }} />
        </view>
      ))}
      {hand(() => hands().hour * 30 + hands().minute / 2, 21, 4)}
      {hand(() => hands().minute * 6, 31, 3)}
      <view class="size-2 rounded-full bg-accent" />
    </view>
  );
}

interface ClockProps {
  now: Accessor<number>;
  minute: Accessor<number>;
  zone: Accessor<string>;
  locale: Accessor<string>;
}

export function ClockFace({ now, minute, zone, locale }: ClockProps) {
  const hands = createMemo(() => wallTime(zone(), minute()));
  const [wide, resize] = createSignal(true);
  const date = createMemo(() => new Intl.DateTimeFormat(locale(), { dateStyle: "full", timeZone: zone() }));
  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        timeStyle: read("interface.clock-show-seconds") ? "medium" : "short",
        hourCycle: hourCycle(),
        timeZone: zone(),
      }),
  );
  return (
    <view class="items-center gap-6 px-6 py-5 bg-raised rounded-group" onLayout={(width) => resize(width >= WIDE)}>
      {() => wide() && <Dial hands={hands} />}
      <view class="grow min-w-0 flex-col gap-1">
        <view class="font-semibold tabular-nums truncate" style={() => ({ fontSize: wide() && !hour12() ? 44 : 32 })}>
          {() => time().format(now())}
        </view>
        <view class="text-body text-muted truncate">{() => date().format(minute())}</view>
      </view>
    </view>
  );
}
