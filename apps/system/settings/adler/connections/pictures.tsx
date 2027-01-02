import { colors, Icon, materials, type IconName } from "@lantharos/kontur";
import { ComputerPicture } from "../system/computer/computer";

const { dark, metal, shell } = materials;

const lit = (on: boolean) => ({ background: on ? colors.accent : colors.control, settle: "smooth" as const });

const WAVES = [10, 36, 62];

function Waves({ strength }: { strength: () => number }) {
  return (
    <view class="absolute overflow-hidden" style={{ width: 62, height: 44, inset: [2, null, null, 47] }}>
      {WAVES.map((size, i) => (
        <view
          class="absolute"
          style={() => ({
            width: size,
            height: size,
            inset: [44 - size / 2 - 5, null, null, 31 - size / 2],
            radius: size / 2,
            round: true,
            borderWidth: 5,
            borderColor: strength() > i ? colors.accent : colors.control,
            settle: "smooth",
          })}
        />
      ))}
    </view>
  );
}

interface RouterProps {
  /** How many of its three waves reach here. */
  strength: () => number;
  wired: () => boolean;
}

function Router({ strength, wired }: RouterProps) {
  return (
    <view class="w-[156px] h-[112px] shrink-0">
      {() => !wired() && <Waves strength={strength} />}
      {[20, 131].map((x, i) => (
        <view
          class="absolute w-[5px] rounded-full"
          style={{ height: 52, inset: [22, null, null, x], rotate: i ? 9 : -9, background: metal }}
        />
      ))}
      <view class="absolute rounded-row items-center justify-between px-3" style={{ ...shell, inset: [62, 8, 14, 8] }}>
        <view class="gap-1.5">
          {[0, 1, 2].map((i) => (
            <view class="size-1.5 rounded-full" style={() => ({ round: true, ...lit(wired() || strength() > i) })} />
          ))}
        </view>
        <view class="gap-1">
          {[0, 1, 2].map((i) => (
            <view
              class="w-3.5 h-3"
              style={() => ({ radius: 2, ...(i === 2 && wired() ? lit(true) : { background: dark }) })}
            />
          ))}
        </view>
      </view>
      {() =>
        wired() && <view class="absolute w-[5px] h-7 rounded-full bg-accent" style={{ inset: [84, null, null, 125] }} />
      }
    </view>
  );
}

/** Dots through the air, or a cable. */
function Link({ on, cable }: { on: () => boolean; cable: () => boolean }) {
  return (
    <view class="grow items-center justify-around" style={{ maxWidth: 110 }}>
      {() =>
        cable() ? (
          <view class="grow h-1 rounded-full" style={() => lit(on())} />
        ) : (
          [0, 1, 2, 3, 4].map(() => (
            <view class="size-1.5 rounded-full" style={() => ({ round: true, ...lit(on()) })} />
          ))
        )
      }
    </view>
  );
}

/** The way from this computer to the internet. */
export function Route({ strength, wired }: RouterProps) {
  const on = () => wired() || strength() > 0;
  return (
    <view class="w-full items-center justify-center gap-4">
      <ComputerPicture size={0.8} />
      <Link on={on} cable={wired} />
      <Router strength={strength} wired={wired} />
      <Link on={on} cable={() => true} />
      <Icon name="globe" size={76} color={() => (on() ? colors.accent : colors.control)} />
    </view>
  );
}

function Joined({ on, name, before }: { on: () => boolean; name: IconName; before: boolean }) {
  const device = (
    <view class="size-14 rounded-full items-center justify-center" style={() => lit(on())}>
      <Icon name={name} size={28} color={() => (on() ? colors.accentText : colors.muted)} />
    </view>
  );
  const dots = (
    <view class="gap-1.5">
      {[0, 1, 2].map(() => (
        <view class="size-1.5 rounded-full" style={() => ({ round: true, ...lit(on()) })} />
      ))}
    </view>
  );
  return <view class="items-center gap-3">{before ? [device, dots] : [dots, device]}</view>;
}

/** This computer among the devices joined to it. */
export function Gathering({ on, icons }: { on: () => boolean; icons: () => IconName[] }) {
  const side = (first: number) => (
    <view class="flex-col gap-3 justify-center">
      {() =>
        icons()
          .filter((_, i) => i % 2 === first)
          .map((name) => <Joined on={on} name={name} before={!first} />)
      }
    </view>
  );
  return (
    <view class="items-center justify-center gap-3">
      {side(0)}
      <ComputerPicture size={1.3}>
        <Icon name="bluetooth" size={48} color={() => (on() ? "#ffffff" : "#ffffff60")} />
      </ComputerPicture>
      {side(1)}
    </view>
  );
}
