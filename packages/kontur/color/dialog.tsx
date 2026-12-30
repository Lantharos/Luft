import { createMemo, createSignal } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { Icon } from "../controls/icon.tsx";
import { Slider, type SliderProps } from "../controls/slider.tsx";
import { TextField } from "../input/field.tsx";
import { Dialog } from "../overlay/dialog.tsx";
import { formats, percent, t } from "../theme/locale.ts";
import { oklchOf, rgbOf, toHex } from "./oklch.ts";

const swatches = [0.9, 0.71, 0.46].map((lightness) =>
  Array.from({ length: 11 }, (_, i) => ({
    lightness,
    color: toHex(rgbOf({ lightness, hue: (i - 1) * 36, chroma: i ? 0.17 : 0 })),
  })),
);

/** Below this a color is gray, and a hue does nothing to it. */
const LEAST_CHROMA = 0.04;
const degrees = new Intl.NumberFormat(formats, { style: "unit", unit: "degree", unitDisplay: "narrow" }).format;

function Amount(props: SliderProps & { format: (value: number) => string }) {
  return (
    <view class="items-center gap-3">
      <view class="text-body shrink-0" style={{ minWidth: 68 }}>
        {props.label}
      </view>
      <Slider {...props} />
      <view class="text-body text-muted tabular-nums justify-end shrink-0" style={{ minWidth: 40 }}>
        {() => props.format(props.current())}
      </view>
    </view>
  );
}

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
                {() =>
                  value() === color && <Icon name="check" size={15} color={lightness > 0.64 ? "#171717" : "#ffffff"} />
                }
              </view>
            ))}
          </view>
        ))}
      </view>
      <view class="flex-col gap-1">
        <Amount
          label={t("ui-color-hue")}
          current={() => Math.round(current().hue)}
          apply={(hue) => set(toHex(rgbOf({ ...current(), hue, chroma: Math.max(LEAST_CHROMA, current().chroma) })))}
          max={360}
          step={1}
          format={degrees}
        />
        <Amount
          label={t("ui-color-lightness")}
          current={() => Math.round(current().lightness * 100) / 100}
          apply={(lightness) => set(toHex(rgbOf({ ...current(), lightness })))}
          format={percent}
        />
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
