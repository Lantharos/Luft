import { createMemo, createSignal, textScale } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { InputSources } from "../keyboard/sources";
import { NavTile } from "./navigation";
import { shortcuts } from "../keyboard/shortcuts";
import { keyboardVisible } from "../keyboard/dictation";
import { read } from "../controls";
import type { Destination } from "../pages";

const shadow = { y: 3, blur: 7, color: "#00000030" };
const shell = { background: { light: "#dedbd6", dark: "#595754" }, boxShadow: shadow };
const key = { background: { light: "#ffffff", dark: "#2b2928" }, boxShadow: { y: 1, blur: 2, color: "#00000038" } };

function Keycaps() {
  return (
    <view class="flex-col gap-[3px] p-[6px] rounded-[10px] w-[156px]" style={shell}>
      {[10, 9, 9, 8, 5].map((count, row) => (
        <view class="gap-[3px]">
          {Array.from({ length: count }, (_, index) => (
            <view
              class="h-2.5 rounded-[2px] w-0"
              style={{
                ...key,
                grow: row === 4 && index === 2 ? 5 : index === 0 || index === count - 1 ? 1 + row / 5 : 1,
              }}
            />
          ))}
        </view>
      ))}
    </view>
  );
}

export function MouseBody() {
  return (
    <view class="flex-col w-[62px] h-[98px] items-center rounded-[29px] overflow-hidden" style={shell}>
      <view class="w-full gap-[2px] h-[43px]">
        {[false, true].map((right) => (
          <view
            class="grow"
            style={() => ({
              background: read("mouse.left-handed") === right ? { light: "#979491", dark: "#e2dfda" } : colors.hover,
            })}
          />
        ))}
      </view>
      <view class="absolute top-3 w-2 h-5 bg-recess rounded-full" />
    </view>
  );
}

function Tablet() {
  return (
    <view
      class="items-center justify-center w-[130px] h-[85px] gap-2 bg-recess rounded-[9px]"
      style={{ boxShadow: shadow }}
    >
      <view class="gap-1 flex-col">
        {Array.from({ length: 4 }, () => (
          <view class="size-[7px] rounded-full bg-selected" />
        ))}
      </view>
      <view class="w-[98px] h-[67px] bg-selected rounded-[4px]" />
      <view
        class="absolute right-6 w-[9px] h-[91px] rounded-full items-end justify-center bg-text"
        style={{ rotate: 32, boxShadow: shadow }}
      >
        <view class="w-[3px] h-4 rounded-full bg-muted mb-5" />
      </view>
    </view>
  );
}

function Printer() {
  return (
    <view class="items-center justify-center">
      <view class="absolute h-20 w-[82px] rounded-[3px] bg-[#faf9f5]" style={{ y: -12, boxShadow: shadow }} />
      <view class="w-[130px] h-[54px] rounded-[10px] flex-col items-center justify-end pb-2" style={shell}>
        <view class="absolute right-3 top-2 size-1.5 rounded-full bg-text" />
        <view class="h-[12px] w-[100px] bg-recess rounded-[4px]" />
      </view>
      <view
        class="absolute w-20 h-9 bg-[#faf9f5] rounded-[2px] p-2 gap-1 flex-col"
        style={{ y: 31, boxShadow: shadow }}
      >
        {[1, 1, 0.6].map((ratio) => (
          <view class="h-[3px] rounded-full bg-[#a09d99]" style={{ width: ratio * 64 }} />
        ))}
      </view>
    </view>
  );
}

const devices = { keyboard: Keycaps, mouse: MouseBody, pen: Tablet, printers: Printer };
export function Devices({ visible, open }: { visible: (id: Destination) => boolean; open: (id: Destination) => void }) {
  const [width, resize] = createSignal(0);
  const links = createMemo(() => (Object.keys(devices) as (keyof typeof devices)[]).filter(visible));
  const columns = createMemo(() => {
    const room = width() / textScale();
    if (room < 480) return 1;
    return links().length === 3 && room >= 620 ? 3 : 2;
  });
  return (
    <>
      <view class="flex-wrap justify-center gap-3" onLayout={(w) => resize(w)}>
        {() =>
          links().map((id) => {
            const label = t("settings-page-" + id);
            const Visual = devices[id];
            return (
              <view
                class="items-center flex-col justify-center gap-3 rounded-[18px] bg-raised hover:bg-hover py-6"
                style={() => ({
                  pressed: { background: colors.selected },
                  width: Math.max(0, Math.floor((width() + 12) / columns()) - 12),
                })}
                accessibility={{ role: "button", label }}
                onClick={() => open(id)}
              >
                <view class="h-[125px] items-center justify-center">
                  <Visual />
                </view>
                <view class="items-center gap-2">
                  <view class="font-semibold text-[16px]">{label}</view>
                  <Icon name="chevron-right" size={15} color={colors.muted} />
                </view>
              </view>
            );
          })
        }
      </view>
      {visible("keyboard") && (
        <>
          <view class="flex-wrap gap-3 mt-3">
            {keyboardVisible("shortcuts") && (
              <NavTile icon="keyboard" title={t("settings-shortcuts-title")} onClick={shortcuts} />
            )}
            {keyboardVisible("dictation") && (
              <NavTile
                icon="mic"
                title={t("settings-dictation-title")}
                value={() =>
                  t(read("dictation.enabled") ? "settings-keyboard-dictation-on" : "settings-keyboard-dictation-off")
                }
                onClick={() => open("keyboard")}
              />
            )}
          </view>
          <InputSources />
        </>
      )}
    </>
  );
}
