import type { Accessor } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { colors } from "../theme/colors.ts";

/** An app’s own artwork, or a plain stand-in while there is none. */
export function AppIcon({
  src,
  size = 32,
}: {
  src: string | null | undefined | Accessor<string | null | undefined>;
  size?: number;
}) {
  const source = typeof src === "function" ? src : () => src;
  return (
    <view class="shrink-0" style={{ width: size, height: size }}>
      {() => {
        const path = source();
        return path ? (
          <image class="size-full" src={path} fit="contain" />
        ) : (
          <view class="size-full items-center justify-center bg-control" style={{ radius: size * 0.28 }}>
            <Icon name="app-window" size={size * 0.55} color={colors.muted} />
          </view>
        );
      }}
    </view>
  );
}
