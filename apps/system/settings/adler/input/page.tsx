import { createMemo } from "@lantharos/adler";
import { colors, Icon, NavTile, t, Tiles } from "@luft/kontur";
import { read } from "../shared/controls";
import type { Navigation } from "../pages";
import { present } from "../shell/sections";
import { tint } from "../shared/tints";
import { Keycaps, MouseBody, Printer, Tablet } from "./drawings";

const devices = { keyboard: Keycaps, mouse: MouseBody, pen: Tablet, printers: Printer };

/** What’s connected, and how to talk to this computer instead. */
export function Devices({ visible, open }: Navigation) {
  const links = createMemo(() =>
    (Object.keys(devices) as (keyof typeof devices)[]).filter((id) => visible(id) && present(id)),
  );
  return (
    <view class="flex-col gap-2">
      {() => (
        <Tiles columns={links().length === 3 ? 3 : 2}>
          {links().map((id) => {
            const label = t("settings-page-" + id);
            const Picture = devices[id];
            return (
              <view
                class="flex-col items-center gap-3 rounded-group bg-raised hover:bg-hover pt-6 pb-5"
                style={{ pressed: { background: colors.selected } }}
                accessibility={{ role: "button", label }}
                onClick={() => open(id)}
              >
                <view class="h-[125px] items-center justify-center">
                  <Picture />
                </view>
                <view class="items-center gap-2">
                  <view class="font-semibold text-label">{label}</view>
                  <Icon name="chevron-right" size={14} color={colors.muted} />
                </view>
              </view>
            );
          })}
        </Tiles>
      )}
      {visible("dictation") && (
        <NavTile
          icon="mic"
          plate={tint("devices")}
          label={t("settings-dictation-title")}
          value={() =>
            t(read("dictation.enabled") ? "settings-keyboard-dictation-on" : "settings-keyboard-dictation-off")
          }
          onClick={() => open("dictation")}
        />
      )}
    </view>
  );
}
