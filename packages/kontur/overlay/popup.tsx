import { motion, type Accessor, type Child, type PopupProps } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { colors } from "../theme/colors.ts";
import { enter } from "../theme/motion.ts";

const arrows = { top: "go-up", bottom: "go-down", left: "go-previous", right: "go-next" };

export function MenuChevron(props: { side?: PopupProps["side"]; open: Accessor<boolean>; size?: number }) {
  return (
    <view
      class="shrink-0 items-center justify-center"
      style={() => ({
        rotate: props.open() ? 180 : 0,
        settle: "smooth",
        settleDuration: motion() === "full" ? 160 : 0,
      })}
    >
      <Icon name={arrows[props.side ?? "bottom"]} size={props.size ?? 13} color={colors.muted} />
    </view>
  );
}

type MenuProps = Pick<PopupProps, "side" | "align" | "gap" | "shift" | "grab" | "onClose" | "onKey" | "onHover"> & {
  width?: number;
  height?: number;
  children: Child;
};

export function MenuPopup({ width, height, children, ...placement }: MenuProps) {
  const fluid = motion() === "full";
  return (
    <popup {...placement} fluid={fluid || undefined}>
      <view
        class="flex-col p-1 rounded-group bg-popup text-text"
        style={{
          width,
          height,
          minWidth: width ? undefined : 190,
          maxWidth: 380,
          borderWidth: 1,
          borderColor: colors.line,
          ...(fluid ? {} : enter()),
        }}
      >
        {children}
      </view>
    </popup>
  );
}
