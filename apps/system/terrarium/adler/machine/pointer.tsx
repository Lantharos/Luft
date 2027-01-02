import { createSignal } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { screen } from "../state/open.ts";

interface Drawn {
  x: number;
  y: number;
  width: number;
  height: number;
}

const pointer = feed<Drawn | null>("terrarium.pointer");

/** The pointer of a machine that moves it itself, drawn where the machine has it. */
export function Pointer() {
  const [room, resize] = createSignal({ width: 0, height: 0 });
  return (
    <view class="absolute inset-0" onLayout={(width, height) => resize({ width, height })}>
      {() => {
        const [drawn, size] = [pointer(), screen()];
        if (!drawn || !size) return;
        const { width, height } = room();
        const scale = Math.min(width / size.width, height / size.height);
        return (
          <image
            class="absolute"
            src="frame:terrarium.cursor"
            style={{
              width: drawn.width * scale,
              height: drawn.height * scale,
              x: (width - size.width * scale) / 2 + drawn.x * scale,
              y: (height - size.height * scale) / 2 + drawn.y * scale,
            }}
          />
        );
      }}
    </view>
  );
}
