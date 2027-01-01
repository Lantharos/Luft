import { materials } from "@luft/kontur";

const { dark, metal, shell } = materials;

/** For a partition that needs its passphrase. */
export function Padlock() {
  return (
    <view class="shrink-0 flex-col items-center" style={{ width: 72, height: 92 }}>
      <view class="overflow-hidden" style={{ width: 46, height: 38 }}>
        <view style={{ width: 46, height: 70, radius: 23, round: true, borderWidth: 8, borderColor: metal }} />
      </view>
      <view class="items-center justify-center rounded-row" style={{ ...shell, width: 72, height: 54 }}>
        <view class="w-1.5 h-4 rounded-full" style={{ background: dark }} />
      </view>
    </view>
  );
}
