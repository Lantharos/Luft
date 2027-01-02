import { untrack } from "@lantharos/adler";
import { Button, enter, t } from "@lantharos/kontur";
import { computer } from "../commands.ts";
import { Mark } from "../drawings/mark.tsx";
import { Frame } from "../frame.tsx";
import { next } from "../state/flow.ts";

/** The first thing whoever gets this computer sees. */
export function Welcome() {
  const { organization } = untrack(computer);
  return (
    <Frame actions={<Button primary label={t("setup-welcome-start")} onClick={next} />}>
      <view class="size-full flex-col items-center justify-center gap-9">
        <view style={enter(0, 18, 0.94, 700)}>
          <Mark height={104} />
        </view>
        <view class="flex-col items-center gap-2.5" style={enter(0, 10, 1, 600)}>
          <view class="font-semibold text-center" style={{ fontSize: 34, lineHeight: 1.25 }} accessibility={{ role: "heading" }}>
            {t("setup-welcome-title")}
          </view>
          <view class="text-label text-muted">
            {organization ? t("setup-welcome-organization", { organization }) : t("setup-welcome-line")}
          </view>
        </view>
      </view>
    </Frame>
  );
}
