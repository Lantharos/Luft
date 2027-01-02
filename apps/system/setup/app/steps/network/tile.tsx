import type { Accessor } from "@lantharos/adler";
import { colors, Icon, type IconName, Spinner } from "@lantharos/kontur";

interface NetworkTileProps {
  icon: Accessor<IconName>;
  name: Accessor<string>;
  secured?: Accessor<boolean>;
  lit?: Accessor<boolean>;
  busy?: Accessor<boolean>;
  problem?: Accessor<string>;
  onClick?: () => void;
}

const never = () => false;

/** A way onto the internet. Its icon lights up once the computer is on it. */
export function NetworkTile(props: NetworkTileProps) {
  const { icon, name, secured = never, lit = never, busy = never, problem, onClick } = props;
  return (
    <view
      class="grow flex-col justify-between p-4 rounded-group bg-raised"
      style={{
        height: 138,
        ...(onClick && { hover: { background: colors.hover }, pressed: { background: colors.selected } }),
      }}
      accessibility={() => ({ role: onClick ? "button" : "group", label: name(), checked: lit() })}
      onClick={onClick}
    >
      <view class="items-center justify-between">
        <view
          class="size-[38px] items-center justify-center rounded-full"
          style={() => ({ background: lit() ? colors.accent : colors.control, settle: "smooth" })}
        >
          {() =>
            busy() ? (
              <Spinner size={18} />
            ) : (
              <Icon name={icon()} size={20} color={lit() ? colors.accentText : colors.text} />
            )
          }
        </view>
        {() =>
          lit() ? <Icon name="check" size={16} /> : secured() && <Icon name="lock" size={14} color={colors.muted} />
        }
      </view>
      <view class="flex-col gap-0.5">
        <view class="text-label font-medium truncate">{name}</view>
        {() => problem?.() && <view class="text-caption text-danger truncate">{problem()}</view>}
      </view>
    </view>
  );
}
