import { createMemo, createResource } from "@lantharos/adler";
import { colors, t } from "@lantharos/kontur";
import { waveform } from "../commands.ts";
import { clock } from "../playback/clock.ts";
import { createScrub, STRIP } from "../shell/dock.tsx";
import { length, seek, song, time } from "./player.ts";

/** How finely songs are measured, and how many of them are remembered. */
const PEAKS = 400;
const REMEMBERED = 200;
const BAR = 3;
const PITCH = 5;

const known = new Map<string, Promise<number[] | null>>();
function measured(path: string) {
  let peaks = known.get(path);
  if (!peaks) {
    if (known.size >= REMEMBERED) known.delete(known.keys().next().value!);
    known.set(path, (peaks = waveform(path, PEAKS)));
  }
  return peaks;
}

/** The song itself, laid out from start to end. */
export function Wave() {
  const scrub = createScrub((share) => seek(share * length()));
  const peaks = createResource(() => song()?.path, measured);
  const count = createMemo(() => Math.floor((scrub.width() + PITCH - BAR) / PITCH));
  const played = createMemo(() => Math.round((length() ? time() / length() : 0) * count()));
  const ahead = createMemo(() => Math.round((scrub.over() ?? 0) * count()));
  const tall = (index: number) => {
    const all = peaks();
    if (!all?.length) return 0;
    const from = Math.floor((index / count()) * all.length);
    return Math.max(...all.slice(from, Math.max(from + 1, Math.floor(((index + 1) / count()) * all.length))));
  };
  return (
    <view
      class="grow items-center"
      style={{ height: STRIP }}
      accessibility={() => ({ role: "slider", label: t("magpie-position"), value: clock(time()) })}
      focusable={false}
      {...scrub.port}
    >
      {() =>
        Array.from({ length: count() }, (_, index) => (
          <view
            class="absolute rounded-full"
            style={() => {
              const height = Math.max(BAR, tall(index) * STRIP);
              return {
                inset: [(STRIP - height) / 2, null, null, index * PITCH],
                width: BAR,
                height,
                background: colors.text,
                opacity: index < played() ? 1 : index < ahead() ? 0.5 : 0.24,
                settle: "smooth",
              };
            }}
          />
        ))
      }
    </view>
  );
}
