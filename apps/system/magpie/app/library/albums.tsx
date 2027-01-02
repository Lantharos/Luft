import { type Accessor } from "@lantharos/adler";
import { colors, Icon, Strip } from "@lantharos/kontur";
import type { Shot } from "../commands.ts";
import { browse } from "../shell/viewer.ts";
import type { Album } from "./shots.ts";
import { thumbnail } from "./thumbnails.ts";

const WIDTH = 232;
const HEIGHT = 156;
const SEAM = 2;

function Cut({ shot, width, height }: { shot: Shot; width: number; height: number }) {
  const look = thumbnail(shot);
  return (
    <view class="shrink-0 bg-raised" style={{ width, height }}>
      {() => look() && <image class="size-full" src={look()!} />}
    </view>
  );
}

/** A few of an album's latest photos, one of them large. */
function Cover({ shots }: { shots: Shot[] }) {
  const [first, second, third] = shots;
  if (!first)
    return (
      <view class="size-full items-center justify-center bg-raised">
        <Icon name="folder" size={34} color={colors.muted} />
      </view>
    );
  if (!third) return <Cut shot={first} width={WIDTH} height={HEIGHT} />;
  const wide = Math.round((WIDTH * 2) / 3);
  const small = { width: WIDTH - wide - SEAM, height: (HEIGHT - SEAM) / 2 };
  return (
    <>
      <Cut shot={first} width={wide} height={HEIGHT} />
      <view class="flex-col" style={{ gap: SEAM }}>
        <Cut shot={second!} {...small} />
        <Cut shot={third} {...small} />
      </view>
    </>
  );
}

/** Folders side by side, which open on a press. */
export function Albums({ albums, bleed }: { albums: Accessor<Pick<Album, "path" | "name" | "shots">[]>; bleed: number }) {
  return () =>
    albums().length > 0 && (
      <view class="flex-col" style={{ padding: [bleed, 0, 10, 0] }}>
        <Strip
          bleed={bleed}
          items={albums().map(({ path, name, shots }) => ({
            label: name,
            onClick: () => void browse(path),
            content: (
              <view class="flex-col gap-2" style={{ width: WIDTH, hover: { opacity: 0.92 } }}>
                <view class="shrink-0 overflow-hidden" style={{ gap: SEAM, height: HEIGHT, radius: 13 }}>
                  <Cover shots={shots} />
                </view>
                <view class="text-label font-semibold truncate px-0.5">{name}</view>
              </view>
            ),
          }))}
        />
      </view>
    );
}
