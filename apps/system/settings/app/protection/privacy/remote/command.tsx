import { copyText } from "@lantharos/adler";
import { IconButton, t } from "@lantharos/kontur";

/** What to type on another computer to reach this one, as it looks there. */
export function Command({ text }: { text: string }) {
  return (
    <view class="items-center gap-3 rounded-group bg-recess pl-5 pr-3 h-[84px]">
      <view class="text-title font-mono text-accent">❯</view>
      <view class="min-w-0 text-title font-mono truncate">{text}</view>
      <view class="w-2.5 h-6 shrink-0 bg-accent" />
      <view class="grow" />
      <IconButton icon="copy" label={t("ui-edit-copy")} onClick={() => copyText(text)} />
    </view>
  );
}
