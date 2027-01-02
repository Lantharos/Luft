import { after, createEffect, createMemo, createSignal, onCleanup, tone, type Accessor } from "@lantharos/adler";
import { colors, enter } from "@lantharos/kontur";

/** A word of greeting in the language. */
export function Greeting({ word }: { word: Accessor<string> }) {
  const shown = createMemo(word);
  return () => (
    <view class="font-semibold" style={{ ...enter(0, 6), fontSize: shown().length > 9 ? 27 : 44 }}>
      {shown()}
    </view>
  );
}

const ROWS = [
  [0, 6, 0],
  [10, 16, 6],
  [19, 25, 16],
] as const;

/** The corner of the keyboard where layouts differ. */
export function Keycaps({ letters }: { letters: Accessor<string> }) {
  const shown = createMemo(letters);
  return () => (
    <view class="flex-col gap-1" style={enter()}>
      {ROWS.map(([from, to, left]) => (
        <view class="gap-1" style={{ margin: [0, 0, 0, left] }}>
          {[...shown().slice(from, to)].map((letter) => (
            <view
              class="size-[27px] items-center justify-center text-caption font-semibold bg-control"
              style={{ radius: 6 }}
            >
              {letter}
            </view>
          ))}
        </view>
      ))}
    </view>
  );
}

const SIZE = 124;

function face(hours: number, minutes: number) {
  const middle = SIZE / 2;
  const ink = tone(colors.text);
  const hand = (turn: number, length: number, width: number) =>
    `<line x1="${middle}" y1="${middle}" x2="${middle}" y2="${middle - length}" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" transform="rotate(${turn} ${middle} ${middle})"/>`;
  const ticks = Array.from({ length: 12 }, (_, at) => {
    const long = at % 3 === 0;
    return `<line x1="${middle}" y1="8" x2="${middle}" y2="${long ? 14 : 10}" stroke="${ink}" stroke-opacity="${long ? 0.7 : 0.3}" stroke-width="2" stroke-linecap="round" transform="rotate(${at * 30} ${middle} ${middle})"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><circle cx="${middle}" cy="${middle}" r="${middle}" fill="${ink}" fill-opacity="0.08"/>${ticks}${hand((hours % 12) * 30 + minutes / 2, 24, 4.5)}${hand(minutes * 6, 35, 3)}<circle cx="${middle}" cy="${middle}" r="4" fill="${ink}"/></svg>`;
}

const MINUTE = 60_000;

/** What time it is there. */
export function Clock({ zone }: { zone: Accessor<string> }) {
  const [now, tick] = createSignal(Date.now());
  createEffect(() => onCleanup(after(MINUTE - (now() % MINUTE), () => tick(Date.now()))));
  const reading = createMemo(
    () => new Intl.DateTimeFormat("en", { timeZone: zone(), hour: "numeric", minute: "numeric", hourCycle: "h23" }),
  );
  const part = (type: "hour" | "minute") =>
    Number(
      reading()
        .formatToParts(now())
        .find((part) => part.type === type)!.value,
    );
  return <image style={{ width: SIZE, height: SIZE }} src={() => face(part("hour"), part("minute"))} />;
}
