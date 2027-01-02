import { createMemo, type Child } from "@lantharos/adler";
import { OptionTile, t, type PlainMessageId } from "@lantharos/kontur";
import { read, set, type Setting, type SettingValue } from "../../shared/settings";
import { Backdrop } from "../wallpaper/current";

/** One value of a setting, drawn on the wallpaper it will show up on. */
export function sample<Name extends Setting>(
  name: Name,
  value: SettingValue<Name>,
  id: PlainMessageId,
  height: number,
  drawing: Child,
) {
  const selected = createMemo(() => read(name) === value);
  return (
    <OptionTile
      framed
      label={t(id)}
      selected={selected}
      onClick={() => {
        if (!selected()) set(name, value);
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
