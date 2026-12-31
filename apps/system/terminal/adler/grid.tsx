import type { Accessor } from "@lantharos/adler";
import { colors } from "@luft/kontur";
import { ink } from "./palette.ts";
import type { Line } from "./sample.ts";

export type CursorShape = "block" | "bar" | "underline";

const CELL = 0.6;

export function Cursor({ shape, size, focused }: { shape: CursorShape; size: number; focused: boolean }) {
  const width = size * CELL;
  const height = size * 1.4;
  if (!focused) return <view style={{ radius: 2, width, height, borderWidth: 1, borderColor: ink.muted }} />;
  return (
    <view style={{ width, height }}>
      <view
        class="absolute"
        style={{
          radius: 2,
          background: ink.text,
          inset: shape === "underline" ? [null, 0, 0, 0] : [0, shape === "bar" ? null : 0, 0, 0],
          width: shape === "bar" ? 2 : undefined,
          height: shape === "underline" ? 2 : undefined,
        }}
      />
    </view>
  );
}

interface GridProps {
  lines: Line[];
  size: number;
  shape: CursorShape;
  focused: Accessor<boolean>;
  marks?: boolean;
  find?: string;
}

export function Grid({ lines, size, shape, focused, marks, find }: GridProps) {
  const height = Math.round(size * 1.5);
  let found = 0;
  const matches = (line: Line) => {
    const text = line.spans.map((span) => span.text).join("");
    return find
      ? [...text.matchAll(new RegExp(find, "g"))].map(({ index }) => ({ index, current: ++found === 2 }))
      : [];
  };
  return (
    <view class="flex-col shrink-0">
      {lines.map((line, index) => (
        <view class="items-center shrink-0" style={{ height, padding: [0, 16, 0, 18] }}>
          {marks && line.mark === "failed" && (
            <view class="absolute left-[7px] size-[5px] rounded-full" style={{ background: colors.danger }} />
          )}
          {matches(line).map(({ index, current }) => (
            <view
              class="absolute"
              style={{
                inset: [1, null, 1, 18 + index * size * CELL - 1],
                width: find!.length * size * CELL + 2,
                radius: 4,
                background: current ? { light: "#f2c14e", dark: "#8a6410" } : { light: "#f2c14e55", dark: "#bda75040" },
              }}
            />
          ))}
          <view class="shrink-0" spans={line.spans} style={{ family: "mono", fontSize: size, lineHeight: 1.5 }} />
          {index === lines.length - 1 && (() => <Cursor shape={shape} size={size} focused={focused()} />)}
        </view>
      ))}
    </view>
  );
}
