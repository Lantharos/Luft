import { Button, t } from "@lantharos/kontur";
import { Present } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";

/** Where installing for someone else ends. */
export function HandedOver() {
  return (
    <Page
      title={t("setup-handed-over-title")}
      detail={t("setup-handed-over-detail")}
      actions={<Button primary label={t("setup-shut-down")} onClick={() => {}} />}
    >
      <view class="items-center justify-center">
        <view style={{ scale: 1.35 }}>
          <Present />
        </view>
      </view>
    </Page>
  );
}
