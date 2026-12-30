import { symbol, type Accessor, type Color } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";

declare const mochi: { names: Record<string, string>; sources: Record<string, string> };

export function Icon(props: { name: string; size?: number; color?: Color | Accessor<Color>; groupHoverColor?: Color }) {
  const size = props.size ?? 17;
  const name = mochi.names[props.name] ?? props.name;
  const color = props.color;
  const dimensions = {
    width: size,
    height: size,
    shrink: 0,
    groupHover: props.groupHoverColor ? { tint: props.groupHoverColor } : undefined,
  };
  return (
    <image
      src={mochi.sources[name] ?? symbol(name)}
      fit="contain"
      style={
        typeof color === "function"
          ? () => ({ ...dimensions, tint: color() })
          : { ...dimensions, tint: color ?? colors.text }
      }
    />
  );
}

