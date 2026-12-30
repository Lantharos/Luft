import { feed } from "@lantharos/adler";
import { t } from "@luft/porcelain";
import type { Users } from "../../src/lib/bindings";
import type { Navigation } from "../pages";
import { computer, navigation, info } from "../sections/shared";
import { Group } from "../controls";
import { loading } from "../connections/common";
import { security } from "../system/encryption";
import { homes } from "../system/homes";
import { changePassword } from "./profile";
import { Prints } from "./prints";
import { AddKeys, Keys } from "./keys";

export function SignIn({ visible }: Navigation) {
  const people = feed<Users | null>("settings.users");
  const preview = computer().preview;
  return (
    <>
      {preview ? (
        <Group>{info("settings-users-name", computer().user)}</Group>
      ) : (
        <Group>
          {() => {
            const data = people();
            if (data === undefined) return loading();
            if (!data) return info("settings-accounts-password", t("settings-unavailable"));
            const { me } = data;
            const label = t(
              me.hasPassword ? "settings-users-password-change-title" : "settings-users-password-set-title",
            );
            return navigation(label, "lock-keyhole", () => changePassword(me));
          }}
          <AddKeys />
        </Group>
      )}
      <Prints />
      <Keys />
      {() => {
        if (preview || !visible("encryption")) return;
        const state = security();
        const disk = state?.trust?.disk;
        const users = people();
        if (state && users && disk?.encrypted && disk.privateHomes) return homes(disk, state.needsRecovery, users);
      }}
    </>
  );
}
