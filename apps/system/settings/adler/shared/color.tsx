import type { Child, Color } from "@lantharos/adler";
import { ColorDialog, colors, Icon, IconButton, openDialog, t } from "@lantharos/kontur";

export function chooseColor(title: string, color: string, choose: (color: string) => void) {
  openDialog((close) => <ColorDialog title={title} value={color} onConfirm={choose} onClose={close} />);
}

/** A color to pick, or what stands in for one. */
export function Swatch({ color, children }: { color?: Color; children?: Child }) {
  return (
    <view
      class="size-9 rounded-full items-center justify-center overflow-hidden bg-control"
      style={{ background: color, boxShadow: { y: 1, blur: 4, color: "#00000030" } }}
    >
      {children}
    </view>
  );
}

/** A color of one’s own, which there may be none of yet. */
export const OwnSwatch = ({ color }: { color: string }) => (
  <Swatch color={color || undefined}>{!color && <Icon name="palette" size={18} color={colors.text} />}</Swatch>
);

export const EditColor = ({ onClick }: { onClick: () => void }) => (
  <IconButton icon="pencil" size={15} label={t("settings-color")} onClick={onClick} />
);
