import { createMemo, createSignal } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { Icon } from "../controls/icon.tsx";
import { Slider } from "../controls/slider.tsx";
import { TextField } from "../input/field.tsx";
import { Dialog } from "../overlay/dialog.tsx";
import { percent, t } from "../theme/locale.ts";
import { oklchOf, rgbOf, toHex } from "./oklch.ts";

const swatches = [0.9, 0.71, 0.46].map((lightness) =>
  Array.from({ length: 11 }, (_, i) => ({
    lightness,
    color: toHex(rgbOf({ lightness, hue: (i - 1) * 36, chroma: i ? 0.17 : 0 })),
  })),
);

interface ColorDialogProps {
  title: string;
  /** As #rrggbb. */
  color: string;
  onChoose: (color: string) => void;
  onClose: () => void;
}

/** Any color at all, from swatches, a lightness slider or its code. */
export function ColorDialog(props: ColorDialogProps) {
  const [value, set] = createSignal(props.color);
  const valid = () => /^#[\da-f]{6}$/i.test(value());
  const current = createMemo(() => oklchOf(valid() ? value() : props.color));
  const lightness = createMemo(() => Math.round(current().lightness * 100) / 100);
  const done = () => {
    if (!valid()) return;
    props.onChoose(value());
    props.onClose();
  };
  return (
    <Dialog
      title={props.title}
      onClose={props.onClose}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={props.onClose} />
          <Button label={t("ui-dialog-done")} primary disabled={() => !valid()} onClick={done} />
        </>
      }
    >
      <view class="flex-col gap-1.5">
        {swatches.map((shades) => (
          <view class="gap-1.5">
            {shades.map(({ color, lightness }) => (
              <view
                class="h-8 w-0 grow rounded-small items-center justify-center"
                style={{ background: color, hover: { opacity: 0.85 } }}
                accessibility={() => ({ role: "button", label: color, checked: value() === color })}
                onClick={() => set(color)}
              >
                {() => value() === color && <Icon name="check" size={15} color={lightness > 0.64 ? "#171717" : "#ffffff"} />}
              </view>
            ))}
          </view>
        ))}
      </view>
      <view class="items-center gap-3">
        <view class="text-body">{t("ui-color-lightness")}</view>
        <Slider
          label={t("ui-color-lightness")}
          current={lightness}
          apply={(next) => set(toHex(rgbOf({ ...current(), lightness: next })))}
          min={0}
          max={1}
          step={0.01}
        />
        <view class="text-body tabular-nums">{() => percent(lightness())}</view>
      </view>
      <view class="items-center gap-3">
        <view class="size-9 rounded-row" style={() => ({ background: valid() ? value() : props.color })} />
        <view class="grow w-0">
          <TextField label={props.title} value={value} onChange={set} onSubmit={done} />
        </view>
      </view>
    </Dialog>
  );
}
