import { createMemo, createSignal } from "@lantharos/adler";
import { Button, Dialog, Icon, TextField, percent, t } from "@luft/porcelain";
import { oklchOf, rgbOf, toHex } from "../../src/lib/components/pickers/color/oklch";
import { Slider } from "../devices/brightness";
import { setDialog } from "../sections/shared";

export function chooseColor(initial: string, save: (color: string) => void) {
  const close = () => setDialog(null);
  setDialog(() => () => {
    const [value, set] = createSignal(initial);
    const valid = () => /^#[\da-f]{6}$/i.test(value());
    const current = createMemo(() => oklchOf(valid() ? value() : initial));
    const lightness = createMemo(() => Math.round(current().lightness * 100) / 100);
    const done = () => {
      if (valid()) {
        save(value());
        close();
      }
    };
    return (
      <Dialog
        title={t("settings-lock-color")}
        onClose={close}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} onClick={close} />
            <Button label={t("ui-dialog-done")} primary disabled={() => !valid()} onClick={done} />
          </>
        }
      >
        <view class="flex-col gap-1.5">
          {[0.9, 0.71, 0.46].map((light) => (
            <view class="gap-1.5">
              {Array.from({ length: 11 }, (_, i) => {
                const color = toHex(rgbOf({ lightness: light, hue: (i - 1) * 36, chroma: i ? 0.17 : 0 }));
                return (
                  <view
                    class="h-8 w-0 grow rounded-[9px] items-center justify-center"
                    style={() => ({ background: color, hover: { opacity: 0.85 } })}
                    accessibility={() => ({ role: "button", label: color, checked: value() === color })}
                    onClick={() => set(color)}
                  >
                    {() => value() === color && <Icon name="check" size={15} color={light > 0.64 ? "#171717" : "#ffffff"} />}
                  </view>
                );
              })}
            </view>
          ))}
        </view>
        <view class="items-center gap-3">
          <view class="text-sm">{t("settings-color-lightness")}</view>
          <Slider
            label={t("settings-color-lightness")}
            current={lightness}
            apply={(l) => set(toHex(rgbOf({ ...current(), lightness: l })))}
            min={0}
            max={1}
            step={0.01}
          />
          <view class="text-sm tabular-nums">{() => percent(lightness())}</view>
        </view>
        <view class="items-center gap-3">
          <view class="size-9 rounded-[10px]" style={() => ({ background: valid() ? value() : initial })} />
          <view class="grow w-0">
            <TextField label={t("settings-lock-color")} value={value} onChange={set} onSubmit={done} />
          </view>
        </view>
      </Dialog>
    );
  });
}
