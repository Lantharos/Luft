import type { Color } from "@lantharos/adler";

interface SampleProps {
  width: number;
  height: number;
  dark: boolean;
  background: string;
  rounded: boolean;
  accent: Color;
}

/** Two windows, one over the other. */
export function SampleWindows({ width, height, dark, background, rounded, accent }: SampleProps) {
  const line = dark ? "#f3f3ef29" : "#1b1b1924";
  const frame = (back: boolean) => (
    <view
      class="absolute overflow-hidden"
      style={{
        x: Math.round(width * (back ? 0.46 : 0.14)),
        y: Math.round(height * (back ? 0.1 : 0.2)),
        width: back ? "40%" : "52%",
        height: back ? "46%" : "56%",
        opacity: back ? 0.94 : 1,
        radius: rounded ? 4 : 0,
        boxShadow: { y: 3, blur: 8, color: "#00000042" },
      }}
    >
      <view style={{ width: "30%", background: dark ? "#151514bb" : "#eeeeebbb" }} />
      <view class="grow flex-col" style={{ background }}>
        <view style={{ height: "18%" }} />
        <view class="rounded-full ml-2" style={{ background: line, width: "71%", height: "7%" }} />
        <view style={{ height: "9%" }} />
        <view class="rounded-full ml-2" style={{ background: line, width: "49%", height: "7%" }} />
        <view class="grow" />
        {!back && (
          <view class="ml-2" style={{ background: accent, width: "35%", height: "13%", radius: rounded ? 10 : 0 }} />
        )}
        <view style={{ height: "14%" }} />
      </view>
    </view>
  );
  return (
    <>
      {frame(true)}
      {frame(false)}
    </>
  );
}
