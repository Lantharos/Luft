import { Button, enter, t } from "@luft/kontur";
import { Mark } from "../drawings/mark.tsx";
import { next } from "../state/flow.ts";

/** The first thing whoever gets this computer sees. */
export function Welcome() {
  return (
    <view class="size-full flex-col items-center justify-center gap-9 pb-4">
      <view style={enter(0, 18, 0.94, 700)}>
        <Mark height={104} />
      </view>
      <view class="flex-col items-center gap-2.5" style={enter(0, 10, 1, 600)}>
        <view class="font-semibold text-center" style={{ fontSize: 34, lineHeight: 1.25 }} accessibility={{ role: "heading" }}>
          {t("setup-welcome-title")}
        </view>
        <view class="text-label text-muted">{t("setup-welcome-line")}</view>
      </view>
      <Button primary label={t("setup-welcome-start")} onClick={next} />
    </view>
  );
}
