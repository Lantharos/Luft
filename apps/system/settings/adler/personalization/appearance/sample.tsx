import { createMemo, type Child } from "@lantharos/adler";
import { OptionTile, t } from "@lantharos/kontur";
import { change, read } from "../../shared/controls";
import { Backdrop } from "../wallpaper/current";

/** One value of a setting, drawn on the wallpaper it will show up on. */
export function sample(name: string, value: string, id: string, height: number, drawing: Child) {
  const selected = createMemo(() => read(name) === value);
  return (
    <OptionTile
      framed
      label={t(id)}
      selected={selected}
      onClick={() => {
        if (!selected()) change({ [name]: value });
      }}
    >
      <Scene height={height}>{drawing}</Scene>
    </OptionTile>
  );
}

/** A small desktop with nothing on it but what’s inside. */
export function Scene({ height, children }: { height: number; children: Child }) {
  return (
    <view class="w-full items-center justify-center rounded-small overflow-hidden bg-recess" style={{ height }}>
      <Backdrop />
      {children}
    </view>
  );
}
