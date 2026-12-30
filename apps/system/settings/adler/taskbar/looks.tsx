import { colors, Row, t } from "@luft/kontur";
import type { Edge } from "@luft/taskbar";
import { change, read } from "../shared/controls";
import { Backdrop } from "../wallpaper/current";
import { LOOKS } from "./options";
import { paint } from "./scene";

/** What a bar is made of, on the wallpaper it will cover. */
export function LookRow({ edge }: { edge: Edge }) {
  const look = () => read<string>(edge + ".look");
  return (
    <Row label={t("settings-taskbar-look")}>
      <view class="text-body text-muted">{() => t("settings-taskbar-look-" + look())}</view>
      <view class="items-center gap-1" focusGroup accessibility={{ role: "group", label: t("settings-taskbar-look") }}>
        {LOOKS.map(({ value, label }) => {
          const selected = () => value === look();
          return (
            <view
              class="group size-9 rounded-full p-[3px] border-[2px]"
              style={() => ({ borderColor: selected() ? colors.accent : "#00000000" })}
              onClick={() => change({ [edge + ".look"]: value })}
              accessibility={() => ({ role: "radio", label: t(label), checked: selected() })}
            >
              <view class="grow overflow-hidden rounded-full bg-recess group-hover:opacity-80">
                <Backdrop round />
                <view class="absolute inset-0 rounded-full" style={paint(value, "bottom")} />
              </view>
            </view>
          );
        })}
      </view>
    </Row>
  );
}
