import { feed } from "@lantharos/adler/shell";
import { Loading, NavTile, Sections, t } from "@lantharos/kontur";
import { Homes } from "../../../protection/encryption/homes";
import { needsRecovery, security } from "../../../protection/encryption/state";
import type { Navigation } from "../../../pages";
import { computer } from "../../../shared/system";
import type { Users } from "../types";
import { Keys } from "./keys";
import { changePassword, passwordTitle } from "./password";
import { Prints } from "./prints";

const users = feed<Users | null>("settings.users");

function Password() {
  return () => {
    const people = users();
    const label = t("settings-accounts-password");
    if (people === undefined) return <Loading label={label} />;
    if (!people) return <NavTile icon="lock-keyhole" label={label} value={t("settings-unavailable")} />;
    return (
      <NavTile icon="lock-keyhole" label={passwordTitle(people.me)} onClick={() => changePassword(people.me)} />
    );
  };
}

export function SignIn({ visible }: Navigation) {
  const { preview, user } = computer();
  return (
    <Sections>
      {preview ? <NavTile icon="user-round" label={t("settings-users-name")} value={user} /> : <Password />}
      <Prints />
      <Keys />
      {!preview &&
        visible("encryption") &&
        (() => {
          const state = security();
          const disk = state?.trust?.disk;
          const people = users();
          return state && people && disk?.encrypted && <Homes disk={disk} required={needsRecovery()} users={people} />;
        })}
    </Sections>
  );
}
