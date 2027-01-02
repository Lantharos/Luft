import { colors, Icon, type IconName } from "@lantharos/kontur";

const LINE = 3;

function Device({ icon, x, y, faded }: { icon: IconName; x: number; y: number; faded?: boolean }) {
  return (
    <view
      class="absolute size-[54px] items-center justify-center rounded-full"
      style={{ round: true, inset: [y - 27, null, null, x - 27], background: faded ? colors.raised : colors.control }}
    >
      <Icon name={icon} size={25} color={faded ? colors.muted : colors.text} />
    </view>
  );
}

const others = [
  ["smartphone", 42, 44],
  ["speaker", 208, 44],
  ["printer", 42, 150],
  ["monitor", 208, 150],
] as const;

/** This computer among the others on its network, joined to them or kept apart. */
export function Neighbours({ open }: { open: boolean }) {
  const [x, y] = [125, 97];
  return (
    <view class="shrink-0" style={{ width: 250, height: 194 }}>
      {open &&
        others.map(([, left, top]) => {
          const [across, down] = [left - x, top - y];
          const length = Math.hypot(across, down);
          return (
            <view
              class="absolute bg-control"
              style={{
                inset: [y + down / 2 - LINE / 2, null, null, x + across / 2 - length / 2],
                width: length,
                height: LINE,
                rotate: (Math.atan2(down, across) * 180) / Math.PI,
              }}
            />
          );
        })}
      {others.map(([icon, left, top]) => (
        <Device icon={icon} x={left} y={top} faded={!open} />
      ))}
      {!open && (
        <view
          class="absolute rounded-full"
          style={{ round: true, inset: [y - 48, null, null, x - 48], width: 96, height: 96, borderWidth: LINE, borderColor: colors.accent }}
        />
      )}
      <view
        class="absolute size-[68px] items-center justify-center rounded-full bg-accent"
        style={{ round: true, inset: [y - 34, null, null, x - 34] }}
      >
        <Icon name="laptop" size={31} color={colors.accentText} />
      </view>
    </view>
  );
}
