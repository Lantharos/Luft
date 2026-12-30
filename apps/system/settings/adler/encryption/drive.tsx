import { colors } from "@luft/kontur";
import { dark, shell } from "../shared/materials";

const WIDTH = 136;
const HEIGHT = 96;
const EDGE = 8;

function Padlock({ locked }: { locked: () => boolean }) {
  const metal = () => (locked() ? colors.accent : dark);
  return (
    <view class="w-10 h-[52px] flex-col items-center justify-end">
      <view
        class="absolute overflow-hidden"
        style={() => ({ inset: [0, null, null, 7], width: 26, height: 24, y: locked() ? 0 : -7, settle: "snappy" })}
      >
        <view
          style={() => ({
            width: 26,
            height: 40,
            radius: 13,
            round: true,
            borderWidth: 5,
            borderColor: metal(),
            settle: "smooth",
          })}
        />
      </view>
      <view
        class="w-10 h-8 rounded-small items-center justify-center"
        style={() => ({ background: metal(), settle: "smooth" })}
      >
        <view
          class="w-1 h-2.5 rounded-full"
          style={() => ({ background: locked() ? colors.accentText : colors.text })}
        />
      </view>
    </view>
  );
}

/** The drive in this computer, filling up while it’s being encrypted. */
export function DrivePicture({ locked, progress }: { locked: () => boolean; progress: () => number }) {
  return (
    <view class="w-[156px] h-[112px] shrink-0 items-center justify-center">
      <view class="rounded-row items-center justify-center" style={{ ...shell, width: WIDTH, height: HEIGHT }}>
        {[EDGE, WIDTH - EDGE - 5].map((x) =>
          [EDGE, HEIGHT - EDGE - 5].map((y) => (
            <view
              class="absolute size-[5px] rounded-full"
              style={{ round: true, background: dark, inset: [y, null, null, x] }}
            />
          )),
        )}
        <view
          class="overflow-hidden rounded-small bg-recess items-center justify-center"
          style={{ width: WIDTH - 40, height: HEIGHT - 16 }}
        >
          <view
            class="absolute left-0 top-0 bottom-0"
            style={() => ({ width: (WIDTH - 40) * progress(), background: colors.selected, settle: "smooth" })}
          />
          <Padlock locked={locked} />
        </view>
      </view>
    </view>
  );
}
