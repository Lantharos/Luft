import { NavTile, Sections, t, Tiles } from "@lantharos/kontur";
import type { Navigation } from "../../pages";
import { tint } from "../../shared/tints";
import { OnlineAccountList } from "./online/accounts";
import { Calendars } from "./online/calendars";
import { Me, Others } from "./people";

const places = [
  { id: "signIn", icon: "key-round", label: "settings-users-sign-in" },
  { id: "login", icon: "monitor", label: "settings-page-login" },
] as const;

export function Accounts({ open, visible }: Navigation) {
  return (
    <Sections>
      <view class="flex-col gap-3">
        <Me />
        <Tiles>
          {places
            .filter(({ id }) => visible(id))
            .map(({ id, icon, label }) => (
              <NavTile icon={icon} plate={tint("protection")} label={t(label)} onClick={() => open(id)} />
            ))}
        </Tiles>
      </view>
      <Others manage={visible("encryption") && visible("signIn")} />
      <OnlineAccountList />
      <Calendars />
    </Sections>
  );
}
