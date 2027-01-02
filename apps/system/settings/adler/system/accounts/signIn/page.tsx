import { Loading, NavTile, Sections, t } from "@lantharos/kontur";
import { computer, security, users } from "../../../commands";
import type { Navigation } from "../../../pages";
import { Homes } from "../../../protection/encryption/homes";
import { needsRecovery } from "../../../protection/encryption/state";
import { Keys } from "./keys";
import { askForPassword, passwordTitle } from "./password";
import { Prints } from "./prints";

function Password() {
  return () => {
    const people = users();
    const label = t("settings-accounts-password");
    if (people === undefined) return <Loading label={label} />;
    if (!people) return <NavTile icon="lock-keyhole" label={label} value={t("settings-unavailable")} />;
    return <NavTile icon="lock-keyhole" label={passwordTitle(people.me)} onClick={() => askForPassword(people.me)} />;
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
