import { feed, forgetImage } from "@lantharos/adler";
import { Dialog, t } from "@luft/porcelain";
import type { LoginScreen, Users, User } from "../../src/lib/bindings";
import { Action, close, loading, run } from "../connections/common";
import { empty, computer, info, picker, setDialog } from "../sections/shared";
import { Group, heading, segment } from "../controls";
import { control, note } from "../privacy/controls";

const displayName = (user: User) => user.realName || user.userName;
function automatic(user: string, people: User[]) {
  if (!user) return run("automatic", "");
  const name = displayName(people.find((person) => person.userName === user)!);
  setDialog(() => () => (
    <Dialog
      title={t("settings-login-automatic-title", { name })}
      onClose={close}
      actions={
        <Action destructive label={t("settings-login-automatic-confirm")} op="automatic" data={() => user} done={close} />
      }
    >
      {note(t("settings-login-automatic-warning", { name }))}
    </Dialog>
  ));
}

export function Login() {
  const current = feed<LoginScreen | null>("settings.login"),
    users = feed<Users | null>("settings.users"),
    allowed = feed<boolean>("settings.login.automatic");
  return () => {
    const screen = current(),
      list = users();
    if (computer().preview || screen === null) return empty("lock", "settings-login-unavailable");
    if (!screen) return loading();
    const people = list ? [list.me, ...list.others] : [];
    const { hiddenUsers: hidden, sharedWallpaper: wallpaper } = screen;
    const choices = [
      { id: "", label: t("settings-login-automatic-off") },
      ...people.map((person) => ({ id: person.userName, label: displayName(person) })),
    ];
    return (
      <>
        {segment(
          "settings-login-wallpaper",
          () => !!wallpaper,
          [
            [false, "settings-login-wallpaper-own"],
            [true, "settings-login-wallpaper-shared"],
          ],
          (next) => run(next ? "wallpaper" : "individual"),
        )}
        {note(t(wallpaper ? "settings-login-wallpaper-shared-description" : "settings-login-wallpaper-own-description"))}
        {wallpaper && (
          <view class="items-center py-3 gap-4">
            <image class="grow h-32 rounded-xl" src={wallpaper} fit="cover" />
            <Action<boolean>
              label={t("settings-login-picture-change")}
              op="wallpaper"
              done={(changed) => {
                if (changed) forgetImage(wallpaper);
              }}
            />
          </view>
        )}
        {heading("settings-login-people")}
        <Group>
          {control(t("settings-login-show-people"), screen.showUsers, "showUsers")}
          {note(t(screen.showUsers ? "settings-login-show-people-on" : "settings-login-show-people-off"))}
          {screen.showUsers &&
            people.map((person) => {
              const user = person.userName;
              return control(
                t("settings-login-show-person", { name: displayName(person) }),
                !hidden.includes(user),
                "hiddenUsers",
                (show) => (show ? hidden.filter((entry) => entry !== user) : [...hidden, user]),
              );
            })}
        </Group>
        {heading("settings-login-signing-in")}
        <Group>
          {screen.sessions.length > 1 &&
            picker(
              t("settings-login-session"),
              [
                { id: "", label: t("settings-login-session-automatic") },
                ...screen.sessions.map(({ id, name: label }) => ({ id, label })),
              ],
              () => screen.defaultSession,
              (session) => run("session", session),
            )}
          {allowed() && people.length > 0
            ? picker(
                t("settings-login-automatic"),
                choices,
                () => screen.automaticLogin,
                (user) => automatic(user, people),
              )
            : info(
                "settings-login-automatic",
                allowed() ? screen.automaticLogin || t("settings-login-automatic-off") : t("ui-row-managed"),
              )}
          {note(t("settings-login-automatic-description"))}
        </Group>
      </>
    );
  };
}
