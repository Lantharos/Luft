import type { Child } from "@lantharos/adler";
import { Backdrop } from "../personalization/wallpaper/current";

interface ScreenProps {
  width?: number;
  /** Height for every bit of width. */
  ratio?: number;
  /** Stands on a foot, the way a monitor does. */
  stand?: boolean;
  children?: Child;
}

/** A display showing the wallpaper, for drawing things on. */
export function Screen({ width = 150, ratio = 0.6, stand = true, children }: ScreenProps) {
  return (
    <view class="flex-col items-center">
      <view
        class="rounded-small overflow-hidden items-center justify-center bg-recess"
        style={{
          width,
          height: width * ratio,
          borderWidth: 3,
          borderColor: { light: "#4b4845", dark: "#5f5d5a" },
          boxShadow: { y: 4, blur: 12, color: "#00000030" },
        }}
      >
        <Backdrop />
        {children}
      </view>
      {stand && (
        <>
          <view style={{ width: width * 0.13, height: 9, background: { light: "#c9c5bf", dark: "#4a4846" } }} />
          <view
            class="rounded-full"
            style={{ width: width * 0.34, height: 4, background: { light: "#b9b5ae", dark: "#5f5d5a" } }}
          />
        </>
      )}
    </view>
  );
}

/** Covers a screen with a colour, all of it at 1. */
export function Shade({ color = "#000000", amount }: { color?: string; amount: () => number }) {
  return <view class="absolute inset-0" style={() => ({ background: color, opacity: amount(), settle: "smooth" })} />;
}

/** Fills the picture of a tile, edge to edge. */
export function Cover({ height, children }: { height: number; children: Child }) {
  return (
    <>
      <view class="w-full" style={{ height }} />
      <view class="absolute inset-0 items-center justify-center">{children}</view>
    </>
  );
}
