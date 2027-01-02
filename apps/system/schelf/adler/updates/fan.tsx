import type { Child } from "@lantharos/adler";
import { enter } from "@lantharos/kontur";
import { path } from "../store/media/pictures.ts";

const spread = [
  { x: -80, y: -6, rotate: -8, size: 74 },
  { x: 80, y: -6, rotate: 8, size: 74 },
  { x: -150, y: 20, rotate: -16, size: 58 },
  { x: 150, y: 20, rotate: 16, size: 58 },
];

/** A few app icons fanned out behind what they’re about. */
export function Fan({ icons, children }: { icons: string[]; children: Child }) {
  const sides = icons.length < 4 ? (icons.length < 2 ? 0 : 2) : 4;
  return (
    <view class="w-full h-[132px] items-center justify-center" style={enter(0, 6, 0.96)}>
      {spread
        .slice(0, sides)
        .map(({ size, ...place }, index) => (
          <image
            class="absolute"
            style={{ ...place, width: size, height: size }}
            src={path(icons[Math.floor((index * icons.length) / sides)]!)}
            fit="contain"
          />
        ))
        .reverse()}
      {children}
    </view>
  );
}
