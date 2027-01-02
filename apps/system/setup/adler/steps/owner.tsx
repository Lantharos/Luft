import type { Child } from "@lantharos/adler";
import { Button, Icon, NavTile, t, Tiles } from "@lantharos/kontur";
import { askForCode } from "../dialogs/organization.tsx";
import { Laptop, Present } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";
import { recoveryRequired, setForSomeoneElse } from "../state/install.ts";
import { joining } from "../state/organization.ts";

const Scene = ({ children }: { children: Child }) => (
  <view class="items-center justify-center" style={{ height: 244 }}>
    {children}
  </view>
);

const choose = (someoneElse: boolean) => {
  setForSomeoneElse(someoneElse);
  next();
};

/** Whether whoever installs Luft also uses it. */
export function Owner() {
  return (
    <Page
      title={t("setup-owner-title")}
      detail={() => joining() && t("setup-owner-joins", { organization: joining()!.name })}
      actions={() => !joining() && <Button label={t("setup-organization-join")} onClick={askForCode} />}
    >
      {() => (
        <Tiles columns={2}>
          <NavTile
            label={t("setup-owner-me")}
            picture={
              <Scene>
                <Laptop>
                  <view class="size-14 rounded-full items-center justify-center bg-surface" style={{ round: true }}>
                    <Icon name="user" size={28} />
                  </view>
                </Laptop>
              </Scene>
            }
            onClick={() => choose(false)}
          />
          <NavTile
            label={t("setup-owner-someone-else")}
            value={t(recoveryRequired() ? "setup-owner-needs-key" : "setup-owner-later")}
            picture={
              <Scene>
                <Present />
              </Scene>
            }
            disabled={recoveryRequired}
            onClick={() => choose(true)}
          />
        </Tiles>
      )}
    </Page>
  );
}
