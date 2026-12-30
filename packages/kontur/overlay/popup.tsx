import { motion, type Child, type PopupProps } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { enter } from "../theme/motion.ts";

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
