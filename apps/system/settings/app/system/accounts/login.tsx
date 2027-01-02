import { createTask, forgetImage } from "@lantharos/adler";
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
import {
  chooseLoginWallpaper,
  clearLoginWallpaper,
  computer,
  hideLoginUsers,
  loginScreen,
  setLoginSession,
  showLoginUsers,
  users,
  type LoginScreen,
  type User,
} from "../../commands";
import { SystemTile } from "../../shared/controls";
import { Cover } from "../../shared/screen";

const nameOf = ({ realName, userName }: User) => realName || userName;

function Wallpaper({ sharedWallpaper: picture }: LoginScreen) {
  const { busy, run } = createTask(async () => {
    if ((await chooseLoginWallpaper()) && picture) forgetImage(picture);
  });
  const choice = (
    <PictureTile
      label={t("settings-login-wallpaper")}
      value={() => (picture ? "shared" : "own")}
      options={(["own", "shared"] as const).map((id) => [id, t(`settings-login-wallpaper-${id}`)] as const)}
      onChange={(next) => void (next === "shared" ? run() : clearLoginWallpaper())}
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
        onClick={() => void run()}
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
        detail={t(showUsers ? "settings-login-show-people-on" : "settings-login-show-people-off")}
        checked={showUsers}
        change={showLoginUsers}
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
                change={(show) => hideLoginUsers(show ? hidden.filter((other) => other !== user) : [...hidden, user])}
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
      options={[["", t("settings-login-session-automatic")], ...sessions.map(({ id, name }) => [id, name] as const)]}
      onChange={(session) => void setLoginSession(session)}
    />
  );
}

export function Login() {
  return () => {
    const screen = loginScreen();
    const list = users();
    if (computer().preview || screen === null) return <Empty icon="lock" title={t("settings-login-unavailable")} />;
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
