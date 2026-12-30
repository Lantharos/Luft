import { createMemo } from "@lantharos/adler";
import { colors, Icon, NavTile, t, Tiles } from "@luft/kontur";
import { read } from "../shared/controls";
import type { Navigation } from "../pages";
import { present } from "../shell/sections";
import { tint } from "../shared/tints";

const shadow = { y: 3, blur: 7, color: "#00000030" };
const shell = { background: { light: "#dedbd6", dark: "#595754" }, boxShadow: shadow };
const key = { background: { light: "#ffffff", dark: "#2b2928" }, boxShadow: { y: 1, blur: 2, color: "#00000038" } };

function Keycaps() {
  return (
    <view class="flex-col gap-[3px] p-[6px] rounded-row w-[156px]" style={shell}>
      {[10, 9, 9, 8, 5].map((count, row) => (
        <view class="gap-[3px]">
          {Array.from({ length: count }, (_, index) => (
            <view
              class="h-2.5 w-0"
              style={{
                radius: 2,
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
    <view class="flex-col w-[62px] h-[98px] items-center overflow-hidden" style={{ ...shell, radius: 29 }}>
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
      class="items-center justify-center w-[130px] h-[85px] gap-2 bg-recess rounded-small"
      style={{ boxShadow: shadow }}
    >
      <view class="gap-1 flex-col">
        {Array.from({ length: 4 }, () => (
          <view class="size-[7px] rounded-full bg-selected" />
        ))}
      </view>
      <view class="w-[98px] h-[67px] bg-selected" style={{ radius: 4 }} />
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
      <view class="absolute h-20 w-[82px] bg-[#faf9f5]" style={{ radius: 3, y: -12, boxShadow: shadow }} />
      <view class="w-[130px] h-[54px] rounded-row flex-col items-center justify-end pb-2" style={shell}>
        <view class="absolute right-3 top-2 size-1.5 rounded-full bg-text" />
        <view class="h-[12px] w-[100px] bg-recess" style={{ radius: 4 }} />
      </view>
      <view
        class="absolute w-20 h-9 bg-[#faf9f5] p-2 gap-1 flex-col"
        style={{ radius: 2, y: 31, boxShadow: shadow }}
      >
        {[1, 1, 0.6].map((ratio) => (
          <view class="h-[3px] rounded-full bg-[#a09d99]" style={{ width: ratio * 64 }} />
        ))}
      </view>
    </view>
  );
}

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
