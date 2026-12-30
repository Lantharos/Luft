import { copyText, feed } from "@lantharos/adler";
import { Dialog, Button, IconButton, t } from "@luft/porcelain";
import type { Network, RemoteLogin, RemoteLoginPolicy, AuthorizedKey, Users, SshSession } from "../../src/lib/bindings";
import { Action, close, confirm, field, loading, scroll } from "../connections/common";
import { Group, heading, row } from "../controls";
import { empty, computer, Feature, jump, setDialog } from "../sections/shared";
import { ask, control, note, timestamp } from "./controls";

const text = (name: string, vars?: Record<string, string>) => t("settings-remote-login-" + name, vars);
function add() {
  const key = field("settings-remote-login-key");
  setDialog(() => () => (
    <Dialog
      title={text("key-add-title")}
      onClose={close}
      size="medium"
      actions={
        <>
          <Action<string | null>
            label={text("key-choose")}
            op="chooseKey"
            done={(value) => {
              if (value) key.set(value);
            }}
          />
          <Action
            label={text("key-add-button")}
            op="addKey"
            data={() => ({ key: key.get().trim() })}
            primary
            disabled={() => !key.get().trim()}
            done={close}
          />
        </>
      }
    >
      {note(text("key-add-description"))}
      {key.render()}
    </Dialog>
  ));
}

function authorized(key: AuthorizedKey) {
  const name = key.comment || text("key-unnamed");
  const remove = () =>
    confirm(
      text("key-remove-title", { name }),
      text("key-remove-description"),
      t("settings-protection-remove"),
      "removeKey",
      key.fingerprint,
    );
  return (
    <view class="gap-3 py-3 items-center">
      <view class="grow min-w-0 flex-col gap-1">
        <view class="font-medium truncate">{name}</view>
        <view class="text-sm text-muted truncate">{key.kind + " · " + key.fingerprint}</view>
      </view>
      <IconButton label={text("key-copy-fingerprint")} icon="copy" onClick={() => copyText(key.fingerprint)} />
      <Button label={t("settings-protection-remove")} onClick={remove} />
    </view>
  );
}
function sessions(items: SshSession[]) {
  return (
    <>
      {heading("settings-remote-login-sessions")}
      <Group>
        {items.map(({ account, address, id, since }) => (
          <view class="items-center gap-4 py-3">
            <view class="grow flex-col gap-1 min-w-0">
              <view class="truncate font-medium">{text("session", { account, address })}</view>
              {note(text("session-since", { when: timestamp(since) }))}
            </view>
            <Button
              label={text("disconnect")}
              onClick={() =>
                confirm(
                  text("disconnect-title", { account, address }),
                  text("disconnect-description"),
                  text("disconnect"),
                  "disconnect",
                  id,
                )
              }
            />
          </view>
        ))}
      </Group>
    </>
  );
}

function hostKeys(current: RemoteLogin) {
  setDialog(() => () => (
    <Dialog title={text("host-keys")} size="large" onClose={close}>
      {note(text("host-keys-explained"))}
      {scroll(
        current.hostKeys.map(({ kind, fingerprint }) => (
          <view class="gap-2 items-center">
            <view class="grow min-w-0 flex-col gap-1">
              <view class="font-semibold">{kind}</view>
              {note(fingerprint)}
            </view>
            <IconButton icon="copy" label={text("key-copy-fingerprint")} onClick={() => copyText(fingerprint)} />
          </view>
        )),
        Math.min(current.hostKeys.length * 72, 288),
      )}
    </Dialog>
  ));
}

export function Remote() {
  const network = feed<Network | null>("settings.remote.network");
  const policy = feed<RemoteLoginPolicy>("settings.remote.policy");
  const state = feed<RemoteLogin | null>("settings.remote"),
    keys = feed<AuthorizedKey[] | null>("settings.authorized");
  const users = feed<Users | null>("settings.remote.users"),
    connected = feed<SshSession[] | null>("settings.remote.sessions");
  return () => {
    const data = state(),
      rules = policy();
    if (computer().preview || data === null) return empty("terminal", "settings-unavailable");
    if (!data || !rules) return loading();
    const command = "ssh " + computer().login + "@" + data.hostname + ".local";
    const specific = (option: "passwords" | "public", checked: boolean) =>
      control(text(option), checked, option, undefined, () =>
        ask(
          "settings-remote-login-" + option + "-title",
          "settings-remote-login-" + option + "-warning",
          "settings-remote-login-" + option + "-allow",
          option,
          true,
        ),
      );
    return (
      <>
        {data.enabled && (
          <Feature title={command} icon="terminal" description={text(data.publicNetworks ? "on-everywhere" : "on-home")}>
            <IconButton icon="copy" label={t("ui-edit-copy")} onClick={() => copyText(command)} />
          </Feature>
        )}
        <Group>
          {rules.allowed
            ? control(t("settings-remote-login"), data.enabled, "enabled", undefined, () =>
                ask(
                  "settings-remote-login-turn-on-title",
                  "settings-remote-login-turn-on-description",
                  "settings-protection-turn-on",
                  "enabled",
                  true,
                ),
              )
            : row(t("settings-remote-login"), note(t("ui-row-managed")))}
          {data.enabled && (
            <>
              {jump(text("host-keys"), () => hostKeys(data))}
              {() => {
                const links = network();
                if (!links) return;
                const addresses = [...links.wired, ...(links.wifi?.networks ?? [])].flatMap(({ state, details }) =>
                  state === "connected" && details ? [...details.ipv4, ...details.ipv6] : [],
                );
                return addresses.length > 0 && row(text("reachable"), note(addresses.join(" · ")));
              }}
            </>
          )}
        </Group>
        {data.enabled && (
          <>
            {() => (connected()?.length ? sessions(connected()!) : null)}
            {() => {
              const entries = keys();
              return (
                (rules.allowed || !!entries?.length) && (
                  <>
                    {heading("settings-remote-login-keys")}
                    <Group>
                      {entries?.map(authorized)}
                      {rules.allowed && jump(text("key-add"), add)}
                    </Group>
                  </>
                )
              );
            }}
            {rules.allowed && (
              <>
                {heading("settings-remote-login-safety")}
                <Group>
                  {() => {
                    const people = users();
                    return (
                      people &&
                      [people.me, ...people.others].map(({ userName: account, realName }) =>
                        control(
                          text("account-label", { account: realName || account }),
                          data.accounts.includes(account),
                          "allow",
                          (allowed) => ({ account, allowed }),
                        ),
                      )
                    );
                  }}
                  {rules.passwords
                    ? specific("passwords", data.passwordLogin)
                    : row(text("passwords"), note(t("ui-row-managed")))}
                  {specific("public", data.publicNetworks)}
                </Group>
              </>
            )}
          </>
        )}
      </>
    );
  };
}
