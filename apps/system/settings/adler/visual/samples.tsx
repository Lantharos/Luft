import { createMemo, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { change, read } from "../controls";
import { Desktop } from "./desktop";

export function sample(key: string, value: string, title: string, height: number, content: Child) {
  const active = createMemo(() => read(key) === value);
  const label = t(title);
  return (
    <view
      class="grow w-0 flex-col gap-2 items-center group"
      accessibility={() => ({ role: "button", label, checked: active() })}
      onClick={() => {
        if (!active()) change({ [key]: value });
      }}
    >
      <view
        class="w-full rounded-[19px] p-[3px] border-[2px]"
        style={() => ({
          height,
          borderColor: active() ? colors.text : "#00000000",
          groupHover: active() ? undefined : { borderColor: colors.muted },
        })}
      >
        <Desktop compact>{content}</Desktop>
      </view>
      <view class="gap-1.5 items-center">
        {() => active() && <Icon name="check" size={15} />}
        <view class="text-[15px] font-medium" style={() => ({ color: active() ? colors.text : colors.muted })}>
          {label}
        </view>
      </view>
    </view>
  );
}
