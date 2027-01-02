import { createEffect, createMemo, createSignal, onCleanup, windowScale, type Accessor } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { drawStrip, lookAhead, stopLookingAhead } from "../commands.ts";
import { clock } from "../playback/clock.ts";
import { createScrub, STRIP } from "../shell/dock.tsx";

/** How many moments of a film its strip knows. */
const STILLS = 24;
/** How wide a moment in the strip is for its height. */
const SLOT = 1.62;
export const PREVIEW = 236;

interface Reel {
  /** Tells the strips apart that are on screen. */
  name: string;
  path: string;
  length: Accessor<number>;
  time: Accessor<number>;
}

/** The moments of a film side by side, darker from where it is on. */
export function Stills({ name, path, length, time, width, height, radius }: Reel & { width: Accessor<number>; height: number; radius: number }) {
  const [drawn, draw] = createSignal(0);
  const known = createMemo(() => length() > 0);
  createEffect(() => {
    if (known()) void drawStrip(name, { path, length: length(), count: STILLS, height: Math.round(height * windowScale()) }, draw);
  });
  const count = createMemo(() => Math.max(1, Math.round(width() / (height * SLOT))));
  const share = () => (length() ? time() / length() : 0);
  return (
    <view class="size-full overflow-hidden bg-raised" style={{ radius }}>
      {() =>
        Array.from({ length: count() }, (_, slot) => {
          const still = Math.floor(((slot + 0.5) / count()) * STILLS);
          return (
            <view class="grow w-0 h-full">
              {() => drawn() > still && <image class="size-full" src={`frame:${name}/${still}`} />}
            </view>
          );
        })
      }
      <view
        class="absolute h-full"
        style={() => ({
          inset: [0, 0, 0, null],
          width: width() * (1 - share()),
          background: "#0c0c0c88",
          settle: "follow",
        })}
      />
    </view>
  );
}

/** Shows a moment that isn't played yet, as soon as it's found. */
function createPreview({ path, length }: Reel, over: Accessor<number | null>, height: Accessor<number>) {
  /** The moment the picture shows. */
  const [found, find] = createSignal<number | null>(null);
  let looking = false;
  let wanted: number | null = null;
  async function look() {
    looking = true;
    while (wanted !== null) {
      const at = wanted;
      wanted = null;
      if (await lookAhead(path, at * length(), Math.round(height() * windowScale()))) find(at);
    }
    looking = false;
  }
  createEffect(() => {
    wanted = over();
    if (wanted === null) find(null);
    else if (!looking) void look();
  });
  onCleanup(() => void stopLookingAhead());
  /** A moment nearby will do until the right one is there. */
  return () => {
    const [at, shown] = [over(), found()];
    if (at === null) return;
    if (shown !== null && Math.abs(shown - at) < 1 / STILLS) return "frame:ahead";
    return `frame:strip/${Math.min(STILLS - 1, Math.floor(at * STILLS))}`;
  };
}

/** The film itself, laid out from start to end, to go anywhere in it. */
export function FilmStrip({
  shape,
  seek,
  peek,
  ...reel
}: Omit<Reel, "name"> & { shape: Accessor<number>; seek: (to: number) => void; peek: (peeking: boolean) => void }) {
  const { length, time } = reel;
  const scrub = createScrub((share) => seek(share * length()));
  const { over, width } = scrub;
  const strip = { ...reel, name: "strip" };
  const height = () => PREVIEW / shape();
  const preview = createPreview(strip, over, height);
  const peeking = createMemo(() => over() !== null && length() > 0);
  createEffect(() => peek(peeking()));
  return (
    <view
      class="grow"
      style={{ height: STRIP }}
      accessibility={() => ({ role: "slider", label: t("magpie-position"), value: clock(time()) })}
      focusable={false}
      {...scrub.port}
    >
      <Stills {...strip} width={width} height={STRIP} radius={10} />
      <view
        class="absolute rounded-full"
        style={() => ({
          inset: [-4, null, -4, 0],
          width: 4,
          x: (length() ? time() / length() : 0) * width() - 2,
          background: "#ffffff",
          boxShadow: { blur: 5, color: "#00000080" },
          settle: "follow",
        })}
      />
      {() =>
        peeking() && (
          <view
            class="absolute flex-col items-center"
            style={() => ({
              inset: [null, null, STRIP + 14, 0],
              width: PREVIEW,
              x: Math.min(width() - PREVIEW, Math.max(0, over()! * width() - PREVIEW / 2)),
            })}
          >
            <view
              class="overflow-hidden"
              style={() => ({
                width: PREVIEW,
                height: height(),
                radius: 12,
                background: "#000000",
                boxShadow: { y: 4, blur: 20, color: "#00000070" },
              })}
            >
              <image class="size-full" src={() => preview() ?? "frame:ahead"} />
            </view>
            <view
              class="absolute px-2 py-0.5 rounded-full text-caption font-semibold tabular-nums"
              style={{ inset: [null, null, 7, null], background: "#000000b0", color: "#ffffff" }}
            >
              {() => clock((over() ?? 0) * length())}
            </view>
          </view>
        )
      }
    </view>
  );
}
