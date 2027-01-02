import { forgetImage } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  colors,
  Empty,
  Icon,
  Loading,
  NavTile,
  PictureTile,
  Section,
  Sections,
  SelectTile,
  Spinner,
  Spread,
  t,
  Tiles,
} from "@lantharos/kontur";
import { createTask, run } from "../../shared/bridge";
import { SystemTile } from "../../shared/controls";
import { Cover } from "../../shared/screen";
import { computer } from "../../shared/system";
import type { LoginScreen, User, Users } from "./types";

const current = feed<LoginScreen | null>("settings.login");
const users = feed<Users | null>("settings.users");

const nameOf = ({ realName, userName }: User) => realName || userName;

function Wallpaper({ sharedWallpaper: picture }: LoginScreen) {
  const { busy, start } = createTask();
  const change = () =>
    start<boolean>("wallpaper", undefined, (changed) => {
      if (changed) forgetImage(picture!);
    });
  const choice = (
    <PictureTile
      label={t("settings-login-wallpaper")}
      value={() => (picture ? "shared" : "own")}
      options={(["own", "shared"] as const).map((id) => [id, t("settings-login-wallpaper-" + id)] as const)}
      onChange={(next) => run(next === "shared" ? "wallpaper" : "individual")}
      picture={(id, selected) => (
        <Icon
          name={id === "own" ? "users-round" : "image"}
          size={30}
          color={() => (selected() ? colors.accent : colors.text)}
        />
      )}
    />
  );
  if (!picture) return choice;
  return (
    <Spread>
      {choice}
      <NavTile
        label={t("settings-login-picture")}
        picture={
          <Cover height={150}>
            <image class="w-full h-full rounded-row" src={picture} fit="cover" />
          </Cover>
        }
        trailing={() => busy() && <Spinner />}
        disabled={busy}
        onClick={change}
      />
    </Spread>
  );
}

function People({ screen, people }: { screen: LoginScreen; people: User[] }) {
  const { hiddenUsers: hidden, showUsers } = screen;
  return (
    <Section title={t("settings-login-people")}>
      <SystemTile
        icon="users-round"
        label={t("settings-login-show-people")}
        detail={t("settings-login-show-people-" + (showUsers ? "on" : "off"))}
        checked={showUsers}
        op="showUsers"
      />
      {showUsers && (
        <Tiles fill>
          {people.map((person) => {
            const user = person.userName;
            return (
              <SystemTile
                icon="user-round"
                label={t("settings-login-show-person", { name: nameOf(person) })}
                checked={!hidden.includes(user)}
                op="hiddenUsers"
                data={(show) => (show ? hidden.filter((entry) => entry !== user) : [...hidden, user])}
              />
            );
          })}
        </Tiles>
      )}
    </Section>
  );
}

function Session({ sessions, defaultSession }: LoginScreen) {
  return (
    <SelectTile
      icon="app-window"
      label={t("settings-login-session")}
      value={() => defaultSession}
      options={[
        ["", t("settings-login-session-automatic")],
        ...sessions.map(({ id, name }) => [id, name] as const),
      ]}
      onChange={(session) => run("session", session)}
    />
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
        {screen.sessions.length > 1 && <Session {...screen} />}
      </Sections>
    );
  };
}
