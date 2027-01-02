import { PictureTile, t } from "@lantharos/kontur";
import type { Edge, Look } from "@luft/taskbar";
import { Swatch } from "../../shared/color";
import { change, read } from "../../shared/controls";
import { Backdrop } from "../wallpaper/current";
import { LOOKS } from "./options";
import { paint } from "./scene";

/** What a bar is made of, on the wallpaper it will cover. */
export function Looks({ edge }: { edge: Edge }) {
  return (
    <PictureTile
      label={t("settings-taskbar-look")}
      value={() => read<Look>(edge + ".look")}
      options={LOOKS.map(({ value, label }) => [value, t(label)] as const)}
      onChange={(look) => change({ [edge + ".look"]: look })}
      picture={(look) => (
        <Swatch>
          <Backdrop round />
          <view class="absolute inset-0 rounded-full" style={paint(look, "bottom")} />
        </Swatch>
      )}
    />
  );
}
