import { createSignal } from "@lantharos/adler";
import { Button, ColorDialog, Dialog, Icon, IconButton, Scroll, Switch, colors, t, percent } from "@luft/kontur";
import type {
  Extension,
  ExtensionSetting,
  ExtensionSettingValue,
  PageOption,
} from "../../../settings/adler/shared/types";
import { close, run, setDialog } from "./state.tsx";
import { row, edit, jump, picker } from "./rows.tsx";
import { preview } from "../store/data.ts";

export function note(value: string | null) {
  return value && <view class="text-body text-muted px-3 pb-2">{value}</view>;
}

export function toggle(title: string, checked: boolean, set: (v: boolean) => void) {
  if (preview()) return <view class="text-body text-muted">{t(checked ? "store-on" : "store-off")}</view>;
  return <Switch label={title} checked={checked} onChange={set} />;
}

export function numberRow(
  title: string,
  value: number,
  min: number,
  max: number,
  step: number,
  unit: string | null,
  set: (v: number) => void,
) {
  const adjust = (by: number) => set(Math.max(min, Math.min(max, Number((value + by * step).toFixed(6)))));
  const display = unit === "percent" && max > min ? percent((value - min) / (max - min)) : String(value) + (unit ?? "");
  return row(
    title,
    <view class="items-center gap-2 bg-recess rounded-row p-0.5">
      <IconButton icon="minus" label={title + " −"} disabled={preview() || value <= min} onClick={() => adjust(-1)} />
      <view class="text-body tabular-nums text-text">{display}</view>
      <IconButton icon="plus" label={title + " +"} disabled={preview() || value >= max} onClick={() => adjust(1)} />
    </view>,
  );
}

export function choose(title: string, value: string, options: PageOption[], set: (v: string) => void) {
  if (options.length && options.every((o) => o.image)) {
    return (
      <view class="flex-col py-2 gap-3">
        <view class="text-label font-medium text-text">{title}</view>
        <view class="flex-wrap gap-3">
          {options.map((option) => (
            <view
              class="w-[114px] gap-1 flex-col items-center p-1.5 rounded-row hover:bg-hover"
              style={{ background: value === option.value ? colors.selected : undefined }}
              accessibility={{ role: "button", label: option.label }}
              onClick={() => set(option.value)}
            >
              <image src={option.image!} fit="contain" class="w-full h-[72px] rounded-small" />
              <view class="text-body text-text truncate">{option.label}</view>
            </view>
          ))}
        </view>
      </view>
    );
  }
  return picker(
    title,
    options.map((option) => ({ id: option.value, label: option.label })),
    () => value,
    set,
  );
}

function multiple(setting: ExtensionSetting, values: string[], set: (next: string[]) => void) {
  return jump(
    setting.label,
    () =>
      setDialog(() => () => {
        const [selection, update] = createSignal(values);
        return (
          <Dialog
            title={setting.label}
            onClose={close}
            actions={
              <Button
                primary
                label={t("ui-dialog-done")}
                disabled={preview() || (() => selection().length < (setting.min ?? 0))}
                onClick={() => {
                  set(selection());
                  close();
                }}
              />
            }
          >
            <view class="min-h-0" style={{ height: Math.min(360, setting.options.length * 48) }}>
              <Scroll>
                {setting.options.map((option) =>
                  row(
                    option.label,
                    <Switch
                      label={option.label}
                      checked={() => selection().includes(option.value)}
                      onChange={(on) =>
                        update((current) =>
                          on ? [...current, option.value] : current.filter((key) => key !== option.value),
                        )
                      }
                    />,
                  ),
                )}
              </Scroll>
            </view>
          </Dialog>
        );
      }),
    setting.options
      .filter((o) => values.includes(o.value))
      .map((o) => o.label)
      .join(", "),
  );
}

function swatches(setting: ExtensionSetting, set: (color: string) => void) {
  const custom = t("settings-extensions-custom-color");
  const value = String(setting.value);
  return row(
    setting.label,
    <view class="gap-2 items-center flex-wrap">
      {setting.swatches.map((swatch) => (
        <view
          class="size-7 items-center justify-center rounded-full"
          style={{ background: swatch.value.startsWith("#") ? swatch.value : colors.accent }}
          accessibility={{ role: "button", label: swatch.label }}
          onClick={() => set(swatch.value)}
        >
          {value === swatch.value && <Icon name="check" size={16} />}
        </view>
      ))}
      <IconButton
        icon="plus"
        label={custom}
        onClick={() =>
          setDialog(() => () => (
            <ColorDialog
              title={custom}
              color={/^#[0-9a-f]{6}$/i.test(value) ? value : "#808080"}
              onChoose={set}
              onClose={close}
            />
          ))
        }
      />
    </view>,
  );
}

export function declared(extension: Extension, setting: ExtensionSetting) {
  const { label, value, kind, options, images } = setting;
  const set = (value: ExtensionSettingValue) => {
    if (!preview()) run("set", { id: extension.id, key: setting.key, value });
  };
  function control() {
    if (kind === "switch") return row(label, toggle(label, value === true, set));
    if (kind === "choices" && Array.isArray(value)) return multiple(setting, value, set);
    if (kind === "choice")
      return choose(
        label,
        String(value),
        options.map((o, i) => ({ ...o, image: images[i] ?? null })),
        set,
      );
    if (kind === "color") return swatches(setting, set);
    if (typeof value === "number")
      return numberRow(label, value, setting.min ?? 0, setting.max ?? 1, setting.step ?? 0.01, setting.unit, set);
    return jump(label, () => edit(label, String(value), set), String(value));
  }
  return (
    <view class="flex-col">
      {control()}
      {note(setting.description)}
    </view>
  );
}
