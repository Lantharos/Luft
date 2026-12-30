import { createMemo } from "@lantharos/adler";
import { NavTile, t, Tiles } from "@luft/kontur";
import { read } from "../shared/controls";
import type { Navigation } from "../pages";
import { present } from "../shell/sections";
import { tint } from "../shared/tints";
import { PrinterPicture } from "../printers/picture";
import { Keycaps, MouseBody, Tablet } from "./drawings";

const devices = { keyboard: Keycaps, mouse: MouseBody, pen: Tablet, printers: () => <PrinterPicture printing /> };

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
            const Picture = devices[id];
            return (
              <NavTile
                label={t("settings-page-" + id)}
                picture={
                  <view class="h-[164px] items-center justify-center">
                    <Picture />
                  </view>
                }
                onClick={() => open(id)}
              />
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
