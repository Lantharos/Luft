import { type Accessor } from "@lantharos/adler";
import { colors, Dialog, openDialog, PictureTile, SliderTile, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { settings } from "../commands.ts";
import { change, TEXT_SIZES } from "../settings.ts";
import { Preview } from "./preview.tsx";

const LINES = [34, 46, 26];

/** Lines that start after a tab, or after spaces. */
function Indented({ spaces, chosen }: { spaces: boolean; chosen: Accessor<boolean> }) {
  const ink = () => (chosen() ? colors.accent : colors.muted);
  return (
    <view class="flex-col justify-center gap-[7px]" style={{ width: 84, height: 46 }}>
      {LINES.map((width, index) => (
        <view class="items-center gap-1.5">
          {index > 0 && (
            <view class="items-center justify-between" style={{ width: 20 }}>
              {spaces ? (
                [0, 1, 2, 3].map(() => <view class="size-[3px] rounded-full" style={() => ({ background: ink() })} />)
              ) : (
                <view class="grow h-[2px] rounded-full" style={() => ({ background: ink() })} />
              )}
            </view>
          )}
          <view class="h-[4px] rounded-full" style={{ width, background: colors.line }} />
        </view>
      ))}
    </view>
  );
}

function Preferences({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title={t("draft-preferences")} size="large" onClose={onClose}>
      <view class="flex-col gap-2">
        <Preview />
        <Tiles>
          <SliderTile
            label={t("draft-text-size")}
            value={() => settings().textSize}
            min={TEXT_SIZES.least}
            max={TEXT_SIZES.most}
            step={1}
            onChange={(textSize) => change({ textSize })}
            format={String}
          />
          <ToggleTile
            icon="text-select"
            label={t("draft-wrap")}
            checked={() => settings().wrap}
            onChange={(wrap) => change({ wrap })}
          />
          <PictureTile
            label={t("draft-new-indent")}
            value={() => settings().spaces}
            options={[
              [false, t("draft-indent-tabs")],
              [true, t("draft-indent-spaces")],
            ]}
            onChange={(spaces) => change({ spaces })}
            picture={(spaces, chosen) => <Indented spaces={spaces} chosen={chosen} />}
          />
          <SliderTile
            label={t("draft-indent-width")}
            value={() => settings().width}
            min={1}
            max={8}
            step={1}
            onChange={(width) => change({ width })}
            format={String}
          />
        </Tiles>
      </view>
    </Dialog>
  );
}

export const openPreferences = () => void openDialog((close) => <Preferences onClose={close} />);
