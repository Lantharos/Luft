import { createSignal, untrack } from "@lantharos/adler";
import { IconButton, MenuPopup, Slider, t } from "@lantharos/kontur";
import { changeVolume, volume } from "../commands.ts";
import { stir } from "../shell/fullscreen.ts";

const STEP = 0.05;

/** How loud it is, which is nothing at all while it's muted. */
export const loudness = () => (volume().muted ? 0 : volume().level);

export const setLevel = (level: number) =>
  void changeVolume({ level: Math.min(1, Math.max(0, level)), muted: false });
export const louder = (steps: number) => setLevel(untrack(volume).level + steps * STEP);
export const toggleMuted = () => void changeVolume({ ...untrack(volume), muted: !untrack(volume).muted });

const icon = () => {
  const level = loudness();
  return level === 0 ? "volume-x" : level < 0.5 ? "volume-1" : "volume-2";
};

/** How loud it is, set in a small window of its own or by scrolling over the button. */
export function VolumeButton() {
  const [open, show] = createSignal(false);
  return (
    <view onScroll={(delta) => louder(-Math.sign(delta))}>
      {() => (
        <IconButton icon={icon()} label={t("magpie-volume")} selected={open} onClick={() => show(!untrack(open))} />
      )}
      {() =>
        open() && (
          <MenuPopup
            side="top"
            align="center"
            gap={8}
            width={232}
            onClose={() => show(false)}
            onKey={({ key }) => key === "Escape" && show(false)}
          >
            <view class="items-center gap-1 pr-3" onMove={stir} onScroll={(delta) => louder(-Math.sign(delta))}>
              {() => (
                <IconButton
                  icon={icon()}
                  label={t(volume().muted ? "magpie-volume-unmute" : "magpie-volume-mute")}
                  onClick={toggleMuted}
                />
              )}
              <Slider label={t("magpie-volume")} value={loudness} onChange={setLevel} />
            </view>
          </MenuPopup>
        )
      }
    </view>
  );
}
