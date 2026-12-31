import { createSignal, tone, type Accessor } from "@lantharos/adler";
import { colors, Dialog, PictureTile, SelectTile, SliderTile, Tiles, ToggleTile } from "@luft/kontur";
import { Cursor, Grid, type CursorShape } from "../grid.tsx";
import { ink } from "../palette.ts";
import type { Line } from "../sample.ts";

type Look = "desktop" | "light" | "dark";

const preview: Line[] = [
  {
    spans: [
      { text: "~/Pictures", color: ink.blue, weight: 700 },
      { text: " › ", color: ink.muted },
      { text: "ls", color: ink.green, weight: 600 },
    ],
  },
  {
    spans: [
      { text: "durrës.jpg  ", color: ink.magenta },
      { text: "notes.txt  ", color: ink.text },
      { text: "summer", color: ink.blue, weight: 700 },
    ],
  },
  {
    spans: [
      { text: "~/Pictures", color: ink.blue, weight: 700 },
      { text: " › ", color: ink.muted },
    ],
  },
];

function Mini({ look }: { look: Look }) {
  const shades = { light: "#fbfbf9", dark: "#1f1f1f" };
  const inks = { light: ["#1f6bb0", "#33793a", "#2a2a27"], dark: ["#73aceb", "#7aba7c", "#e4e4de"] };
  const half = (side: "light" | "dark") => (
    <view class="grow w-0 h-full flex-col gap-[5px] pt-[9px] pl-2 overflow-hidden" style={{ background: shades[side] }}>
      {[22, 30, 15].map((width, i) => (
        <view class="h-[3px] shrink-0 rounded-full" style={{ width, background: inks[side][i] }} />
      ))}
    </view>
  );
  return (
    <view class="overflow-hidden rounded-small" style={{ width: 74, height: 46 }}>
      {look !== "dark" && half("light")}
      {look !== "light" && half("dark")}
      <view class="absolute inset-0 rounded-small" style={{ borderWidth: 1, borderColor: colors.line }} />
    </view>
  );
}

function Preview({
  size,
  shape,
  clear,
}: {
  size: Accessor<number>;
  shape: Accessor<CursorShape>;
  clear: Accessor<number>;
}) {
  const veil = (alpha: number) =>
    Math.round(alpha * 255)
      .toString(16)
      .padStart(2, "0");
  return (
    <view class="rounded-group overflow-hidden shrink-0" style={{ height: 118 }}>
      <image
        class="absolute inset-0 size-full"
        fit="cover"
        src="/usr/share/backgrounds/luft/Luft/Night.jpg"
        style={() => ({ opacity: clear() > 0 ? 1 : 0 })}
      />
      <view
        class="grow flex-col justify-center"
        style={() => ({ background: tone(colors.surface) + veil(1 - clear()) })}
      >
        {() => <Grid lines={preview} size={(size() * 4) / 3} shape={shape()} focused={() => true} />}
      </view>
    </view>
  );
}

export function Preferences({ onClose }: { onClose: () => void }) {
  const [look, setLook] = createSignal<Look>("desktop");
  const [shape, setShape] = createSignal<CursorShape>("block");
  const [size, setSize] = createSignal(10);
  const [clear, setClear] = createSignal(0.25);
  const [blink, setBlink] = createSignal(false);
  const [copy, setCopy] = createSignal(false);
  const [read, setRead] = createSignal(false);
  const [shell, setShell] = createSignal("");
  const [history, setHistory] = createSignal(10000);
  return (
    <Dialog title="Preferences" size="large" onClose={onClose}>
      <view class="flex-col gap-2">
        <Preview size={size} shape={shape} clear={clear} />
        <Tiles>
          <PictureTile
            label="Style"
            current={look}
            options={[
              ["desktop", "Desktop"],
              ["light", "Light"],
              ["dark", "Dark"],
            ]}
            choose={setLook}
            picture={(id) => <Mini look={id} />}
          />
          <PictureTile
            label="Cursor"
            current={shape}
            options={[
              ["block", "Block"],
              ["bar", "Bar"],
              ["underline", "Underline"],
            ]}
            choose={setShape}
            picture={(id) => (
              <view class="h-[46px] items-center gap-[3px]">
                <view style={{ family: "mono", fontSize: 21, color: ink.muted }}>a</view>
                <Cursor shape={id} size={20} focused />
              </view>
            )}
          />
          <SliderTile
            label="Text size"
            current={size}
            min={7}
            max={20}
            step={1}
            apply={setSize}
            format={(value) => `${value} pt`}
          />
          <SliderTile
            label="See-through"
            current={clear}
            min={0}
            max={0.8}
            step={0.05}
            apply={setClear}
            format={(value) => (value ? `${Math.round(value * 100)}%` : "Off")}
          />
        </Tiles>
        <Tiles columns={3} narrowest={150}>
          <ToggleTile tall icon="insert-text" label="Blinking cursor" checked={blink} onChange={setBlink} />
          <ToggleTile tall icon="copy" label="Copy on select" checked={copy} onChange={setCopy} />
          <ToggleTile
            tall
            icon="clipboard-paste"
            label="Programs can read copied text"
            checked={read}
            onChange={setRead}
          />
        </Tiles>
        <Tiles>
          <SelectTile
            icon="terminal"
            label="Shell"
            current={shell}
            options={[
              ["", "bash, your default"],
              ["zsh", "zsh"],
              ["fish", "fish"],
            ]}
            choose={setShell}
          />
          <SelectTile
            icon="history"
            label="History"
            current={history}
            options={[
              [1000, "1,000 lines"],
              [10000, "10,000 lines"],
              [100000, "100,000 lines"],
            ]}
            choose={setHistory}
          />
        </Tiles>
      </view>
    </Dialog>
  );
}
