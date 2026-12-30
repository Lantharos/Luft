import { colors, Icon } from "@luft/kontur";
import { dark, metal, shell } from "../../shared/materials";

const WIDTH = 124;
const HEIGHT = 96;
const FRAME = 8;
const DOOR = WIDTH - FRAME * 2;
const AJAR = 26;

const keys = ["key-round", "key-round", "key-round", "key-round", "fingerprint", "key-round"];

function Dial() {
  return (
    <view
      class="size-12 rounded-full items-center justify-center"
      style={{ round: true, borderWidth: 4, borderColor: metal }}
    >
      {[0, 60, 120].map((rotate) => (
        <view class="absolute w-11 h-1 rounded-full" style={{ rotate, background: metal }} />
      ))}
      <view class="size-4 rounded-full" style={{ round: true, background: colors.accent }} />
    </view>
  );
}

/** A safe that stands open while what’s inside can be used. */
export function Safe({ locked }: { locked: () => boolean }) {
  return (
    <view class="w-[156px] h-[112px] shrink-0 flex-col items-center justify-center">
      <view class="rounded-row" style={{ ...shell, width: WIDTH, height: HEIGHT }}>
        <view class="absolute rounded-small bg-recess overflow-hidden" style={{ inset: [FRAME, FRAME, FRAME, FRAME] }}>
          <view class="absolute flex-col justify-center gap-2" style={{ inset: [0, 0, 0, AJAR] }}>
            {[0, 3].map((from) => (
              <view class="justify-center gap-2">
                {keys.slice(from, from + 3).map((name) => (
                  <Icon name={name} size={18} color={colors.accent} />
                ))}
              </view>
            ))}
          </view>
        </view>
        <view
          class="absolute rounded-small overflow-hidden items-center justify-center"
          style={() => ({
            ...shell,
            inset: [FRAME, null, FRAME, FRAME],
            width: locked() ? DOOR : AJAR - 6,
            borderWidth: 1,
            borderColor: dark,
            settle: "smooth",
          })}
        >
          <view style={() => ({ opacity: locked() ? 1 : 0, settle: "smooth" })}>
            <Dial />
          </view>
        </view>
      </view>
      <view class="justify-between" style={{ width: WIDTH - 24 }}>
        {[0, 1].map(() => (
          <view class="w-5 h-1.5" style={{ background: dark }} />
        ))}
      </view>
    </view>
  );
}
