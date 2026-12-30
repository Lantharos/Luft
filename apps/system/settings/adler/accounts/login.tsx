import { feed, forgetImage } from "@lantharos/adler";
import { Empty, Group, Loading, Row, Section, Sections, SelectRow, t, ValueRow } from "@luft/kontur";
import { run } from "../shared/bridge";
import { SystemSwitch } from "../shared/controls";
import { Action, confirm } from "../shared/dialogs";
import { computer } from "../shared/system";
import type { LoginScreen, User, Users } from "../shared/types";

const current = feed<LoginScreen | null>("settings.login");
const users = feed<Users | null>("settings.users");
const allowed = feed<boolean>("settings.login.automatic");

const nameOf = ({ realName, userName }: User) => realName || userName;

function automatic(user: string, people: User[]) {
  if (!user) return run("automatic", "");
  const name = nameOf(people.find(({ userName }) => userName === user)!);
  confirm({
    title: t("settings-login-automatic-title", { name }),
    detail: t("settings-login-automatic-warning", { name }),
    action: t("settings-login-automatic-confirm"),
    op: "automatic",
    data: user,
  });
}

function Wallpaper({ sharedWallpaper: picture }: LoginScreen) {
  return (
    <Group>
      <SelectRow
        label={t("settings-login-wallpaper")}
        current={() => (picture ? "shared" : "own")}
        options={(["own", "shared"] as const).map((id) => [id, t("settings-login-wallpaper-" + id)] as const)}
        choose={(next) => run(next === "shared" ? "wallpaper" : "individual")}
      />
      {picture && (
        <Row label={t("settings-login-picture")}>
          <image class="w-[64px] h-10 rounded-small" src={picture} fit="cover" />
          <Action<boolean>
            label={t("settings-login-picture-change")}
            op="wallpaper"
            done={(changed) => {
              if (changed) forgetImage(picture);
            }}
          />
        </Row>
      )}
    </Group>
  );
}

function People({ screen, people }: { screen: LoginScreen; people: User[] }) {
  const { hiddenUsers: hidden, showUsers } = screen;
  return (
    <Section title={t("settings-login-people")}>
      <Group>
        <SystemSwitch
          label={t("settings-login-show-people")}
          detail={t("settings-login-show-people-" + (showUsers ? "on" : "off"))}
          checked={showUsers}
          op="showUsers"
        />
        {showUsers &&
          people.map((person) => {
            const user = person.userName;
            return (
              <SystemSwitch
                label={t("settings-login-show-person", { name: nameOf(person) })}
                checked={!hidden.includes(user)}
                op="hiddenUsers"
                data={(show) => (show ? hidden.filter((entry) => entry !== user) : [...hidden, user])}
              />
            );
          })}
      </Group>
    </Section>
  );
}

function SigningIn({ screen, people }: { screen: LoginScreen; people: User[] }) {
  const { sessions, defaultSession, automaticLogin } = screen;
  const off = t("settings-login-automatic-off");
  return (
    <Section title={t("settings-login-signing-in")}>
      <Group>
        {sessions.length > 1 && (
          <SelectRow
            label={t("settings-login-session")}
            current={() => defaultSession}
            options={[
              ["", t("settings-login-session-automatic")],
              ...sessions.map(({ id, name }) => [id, name] as const),
            ]}
            choose={(session) => run("session", session)}
          />
        )}
        {allowed() && people.length > 0 ? (
          <SelectRow
            label={t("settings-login-automatic")}
            current={() => automaticLogin}
            options={[["", off], ...people.map((person) => [person.userName, nameOf(person)] as const)]}
            choose={(user) => automatic(user, people)}
          />
        ) : (
          <ValueRow
            label={t("settings-login-automatic")}
            value={allowed() ? automaticLogin || off : t("ui-row-managed")}
          />
        )}
      </Group>
    </Section>
  );
}

export function Login() {
  return () => {
    const screen = current();
    const list = users();
    if (computer().preview || screen === null)
      return <Empty icon="lock" title={t("settings-login-unavailable")} />;
    if (!screen) return <Loading label={t("settings-page-login")} />;
    const people = list ? [list.me, ...list.others] : [];
    return (
      <Sections>
        <Wallpaper {...screen} />
        <People screen={screen} people={people} />
        <SigningIn screen={screen} people={people} />
      </Sections>
    );
  };
}
