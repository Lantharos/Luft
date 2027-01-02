import { textScale, type Style, type TextSpan } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { backdrop, LINE_HEIGHT, settings, shades, type Settings } from "./settings.ts";

/** How wide a letter is in the terminal’s font, next to its size. */
const LETTER = 0.6;
const PROMPT = "~/Pictures";

const wallpaper = feed<{ light: string | null; dark: string | null }>("terminal.wallpaper");

export function Cursor({ shape, size, color }: { shape: Settings["cursorStyle"]; size: number; color: string }) {
  const width = size * LETTER;
  const height = size * LINE_HEIGHT;
  return (
    <view style={{ width, height }}>
      <view
        class="absolute"
        style={{
          radius: 1,
          background: color,
          inset: shape === "underline" ? [null, 0, 0, 0] : [0, shape === "bar" ? null : 0, 0, 0],
          width: shape === "bar" ? 2 : undefined,
          height: shape === "underline" ? 2 : undefined,
        }}
      />
    </view>
  );
}

/** A terminal as it looks with what is chosen. */
export function Preview() {
  const font = (): Style => ({ family: "mono", fontSize: settings().fontSize, lineHeight: LINE_HEIGHT });
  const prompt = (typed: string): TextSpan[] => {
    const { ansi, foreground } = shades();
    return [
      { text: PROMPT, color: ansi[12], weight: 700 },
      { text: " › ", color: ansi[8] },
      { text: typed, color: foreground },
    ];
  };
  const files = (): TextSpan[] => {
    const { ansi, foreground } = shades();
    return [
      { text: "durrës.jpg  ", color: ansi[5] },
      { text: "notes.txt  ", color: foreground },
      { text: "summer", color: ansi[12], weight: 700 },
    ];
  };
  return (
    <view class="rounded-group overflow-hidden shrink-0" style={{ height: 142 }}>
      {() => {
        const picture = wallpaper()?.[shades().dark ? "dark" : "light"];
        return picture && <image class="absolute inset-0 size-full" fit="cover" src={picture} />;
      }}
      <view class="grow flex-col justify-center m-3 pl-4 rounded-small" style={() => ({ background: backdrop() })}>
        <view class="shrink-0" spans={() => prompt("ls")} style={font} />
        <view class="shrink-0" spans={files} style={font} />
        <view class="shrink-0 items-center">
          <view class="shrink-0" spans={() => prompt("")} style={font} />
          {() => (
            <Cursor shape={settings().cursorStyle} size={settings().fontSize * textScale()} color={shades().cursor} />
          )}
        </view>
      </view>
    </view>
  );
}
