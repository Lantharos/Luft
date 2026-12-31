import type { Accessor, DrawnLine } from "@lantharos/adler";

interface GraphProps {
  /** What the lines show, for people who can’t see them. */
  label: string;
  /** How things stand now, for the same. */
  value?: Accessor<string>;
  /** The first is on top. */
  lines: Accessor<DrawnLine[]>;
  /** How many values ever arrived. */
  count: Accessor<number>;
  /** How many values there is room for. */
  points: Accessor<number>;
  /** The value at the top. */
  most: Accessor<number>;
  /** Whether the lines slide along as values arrive. */
  slides?: Accessor<boolean>;
  /** How many equal parts faint lines divide the height in. */
  guides?: number;
  thickness?: number;
}

/** Lines through values that keep arriving, filling the space they’re given. */
export function Graph(props: GraphProps) {
  const { label, value, lines, count, points, most, slides, guides = 0, thickness } = props;
  return (
    <view class="grow min-w-0 min-h-0" accessibility={() => ({ role: "image", label, value: value?.() })}>
      {guides > 1 && (
        <view class="absolute inset-0 flex-col">
          {Array.from({ length: guides * 2 - 1 }, (_, index) =>
            index % 2 ? <view class="h-px bg-line" /> : <view class="grow" />,
          )}
        </view>
      )}
      <graph
        class="grow"
        view={() => ({
          lines: lines(),
          points: points(),
          most: most(),
          count: count(),
          width: thickness,
          slides: slides?.() ?? true,
        })}
      />
    </view>
  );
}
