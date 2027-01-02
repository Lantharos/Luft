import type { Child } from "@lantharos/adler";
import { Button, Icon, NavTile, t, Tiles } from "@lantharos/kontur";
import { Laptop, Present } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";

const Scene = ({ children }: { children: Child }) => (
  <view class="items-center justify-center" style={{ height: 244 }}>
    {children}
  </view>
);

/** Whether whoever installs Luft also uses it. */
export function Owner() {
  return (
    <Page title={t("setup-owner-title")} actions={<Button label={t("setup-organization-join")} onClick={() => {}} />}>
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
          onClick={next}
        />
        <NavTile
          label={t("setup-owner-someone-else")}
          value={t("setup-owner-later")}
          picture={
            <Scene>
              <Present />
            </Scene>
          }
          onClick={next}
        />
      </Tiles>
    </Page>
  );
}
