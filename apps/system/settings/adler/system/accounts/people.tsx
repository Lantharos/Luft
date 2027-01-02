import { createSignal, forgetImage } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Avatar, Group, Icon, openDialog, PromptDialog, Row, Section, Spinner, t } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { administration } from "../../protection/encryption/homes";
import { needsRecovery, security } from "../../protection/encryption/state";
import { Header } from "../../shared/header";
import { computer } from "../../shared/system";
import type { User, Users } from "./types";
import { policy } from "../../shell/visibility";

const users = feed<Users | null>("settings.users");

function accountType({ userName, administrator }: User) {
  const rules = policy()!;
  if (rules.kiosk.account === userName) return t("settings-users-kiosk");
  if (rules["one-app"].accounts.includes(userName)) return t("settings-users-one-app");
  return t(administrator ? "settings-users-administrator" : "settings-users-standard");
}

const rename = (name: string) =>
  openDialog((close) => (
    <PromptDialog
      title={t("settings-users-name-title")}
      value={name}
      confirm={t("settings-users-save")}
      onClose={close}
      onConfirm={(next) => {
        if (next !== name) run("displayName", next);
      }}
    />
  ));

function Picture({ name, picture, editable }: { name: string; picture?: string | null; editable: boolean }) {
  const [busy, setBusy] = createSignal(false);
  const portrait = <Avatar picture={picture} name={name} size={76} />;
  if (!editable) return portrait;
  const choose = () => {
    if (busy()) return;
    setBusy(true);
    run("picture", undefined, () => picture && forgetImage(picture), () => setBusy(false));
  };
  return (
    <view
      class="group size-[76px] shrink-0 rounded-full"
      accessibility={{ role: "button", label: t("settings-users-picture") }}
      onClick={choose}
    >
      {portrait}
      <view class="absolute inset-0 rounded-full items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100">
        <Icon name="camera" size={22} color="#ffffff" />
      </view>
      {() =>
        busy() && (
          <view class="absolute inset-0 rounded-full items-center justify-center bg-black/50">
            <Spinner color="#ffffff" size={22} />
          </view>
        )
      }
    </view>
  );
}

/** The person using this computer. */
export function Me() {
  const { preview, user, login } = computer();
  return () => {
    const me = users()?.me;
    const name = me?.realName || me?.userName || user;
    const editable = !!me && !preview;
    return (
      <Header
        picture={<Picture name={name} picture={me?.picture} editable={editable} />}
        title={name}
        detail={me ? me.userName + " · " + accountType(me) : login}
        rename={editable && { label: t("settings-users-name-title"), run: () => rename(name) }}
      />
    );
  };
}

/** Everyone else with an account, and accounts whose files were kept. */
export function Others({ manage }: { manage: boolean }) {
  return () => {
    const people = users();
    if (!people || computer().preview) return null;
    const { me, others } = people;
    const state = manage && me.administrator ? security() : undefined;
    const disk = state?.trust?.disk;
    const admin = state && disk?.encrypted ? administration(disk, needsRecovery()) : undefined;
    const listed = others.length > 0 || !!admin?.kept.length;
    if (!listed && !admin?.add) return null;
    return (
      <Section title={t("settings-users-others")} action={admin?.add}>
        {listed && (
          <Group>
            {others.map((person) => {
              const name = person.realName || person.userName;
              return (
                <Row leading={<Avatar picture={person.picture} name={name} />} label={name} detail={accountType(person)}>
                  {admin?.menu(person.userName)}
                </Row>
              );
            })}
            {admin?.kept}
          </Group>
        )}
      </Section>
    );
  };
}
