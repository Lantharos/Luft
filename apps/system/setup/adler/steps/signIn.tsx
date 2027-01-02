import { Button, Icon, NavTile, SecurityKeyPicture, t, Tiles } from "@lantharos/kontur";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";

/** Quicker ways to sign in than typing the password. */
export function SignIn() {
  return (
    <Page title={t("setup-sign-in-title")} actions={<Button label={t("setup-not-now")} onClick={next} />}>
      <Tiles columns={2}>
        <NavTile
          label={t("setup-sign-in-finger")}
          picture={
            <view class="items-center justify-center" style={{ height: 232 }}>
              <Icon name="fingerprint" size={92} />
            </view>
          }
          onClick={() => {}}
        />
        <NavTile
          label={t("setup-sign-in-key")}
          picture={
            <view class="w-full" style={{ height: 232 }}>
              <SecurityKeyPicture state={() => "out"} />
            </view>
          }
          onClick={() => {}}
        />
      </Tiles>
    </Page>
  );
}
