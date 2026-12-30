import type { Accessor } from "@lantharos/adler";
import { ColorDialog, LinkRow, openDialog, t } from "@luft/kontur";

export function chooseColor(title: string, color: string, choose: (color: string) => void) {
  openDialog((close) => <ColorDialog title={title} color={color} onChoose={choose} onClose={close} />);
}

/** Shows a color, and opens where it can be changed. */
export function ColorRow({ color, onClick }: { color: Accessor<string>; onClick: () => void }) {
  return (
    <LinkRow
      label={t("settings-color")}
      value={<view class="size-6 rounded-full" style={() => ({ background: color() })} />}
      onClick={onClick}
    />
  );
}
