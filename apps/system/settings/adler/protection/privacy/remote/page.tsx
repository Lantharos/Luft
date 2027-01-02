import { Button, Empty, Group, Loading, NavTile, Row, Section, Sections, t, Tiles } from "@lantharos/kontur";
import {
  allowRemoteAccount,
  authorizedKeys,
  computer,
  disconnectSshSession,
  network,
  policy,
  remoteLogin,
  setRemoteLogin,
  setRemoteOnPublicNetworks,
  setRemotePasswords,
  sshSessions,
  users,
  type RemoteLogin,
  type SshSession,
} from "../../../commands";
import { SystemTile } from "../../../shared/controls";
import { confirm } from "../../../shared/dialogs";
import { ManagedTile } from "../../../shared/managed";
import { timestamp } from "../../../shared/time";
import { Command } from "./command";
import { AuthorizedKeys, showHostKeys } from "./keys";

const turnOn = () =>
  confirm({
    title: t("settings-remote-login-turn-on-title"),
    detail: t("settings-remote-login-turn-on-description"),
    confirm: t("settings-protection-turn-on"),
    destructive: false,
    onConfirm: () => setRemoteLogin(true),
  });

const allowPasswords = () =>
  confirm({
    title: t("settings-remote-login-passwords-title"),
    detail: t("settings-remote-login-passwords-warning"),
    confirm: t("settings-remote-login-passwords-allow"),
    destructive: false,
    onConfirm: () => setRemotePasswords(true),
  });

const allowPublicNetworks = () =>
  confirm({
    title: t("settings-remote-login-public-title"),
    detail: t("settings-remote-login-public-warning"),
    confirm: t("settings-remote-login-public-allow"),
    destructive: false,
    onConfirm: () => setRemoteOnPublicNetworks(true),
  });

function disconnect({ account, address, id }: SshSession) {
  confirm({
    title: t("settings-remote-login-disconnect-title", { account, address }),
    detail: t("settings-remote-login-disconnect-description"),
    confirm: t("settings-remote-login-disconnect"),
    onConfirm: () => disconnectSshSession(id),
  });
}

function addresses() {
  const links = network();
  if (!links) return "";
  return [...links.wired, ...(links.wifi?.networks ?? [])]
    .flatMap(({ state, details }) => (state === "connected" && details ? [...details.ipv4, ...details.ipv6] : []))
    .join(" · ");
}

function Sessions() {
  return () => {
    const items = sshSessions();
    if (!items?.length) return null;
    return (
      <Section title={t("settings-remote-login-sessions")}>
        <Group>
          {items.map((session) => (
            <Row
              label={t("settings-remote-login-session", { account: session.account, address: session.address })}
              detail={t("settings-remote-login-session-since", { when: timestamp(session.since) })}
            >
              <Button label={t("settings-remote-login-disconnect")} onClick={() => disconnect(session)} />
            </Row>
          ))}
        </Group>
      </Section>
    );
  };
}

function Safety({ data, passwords }: { data: RemoteLogin; passwords: boolean }) {
  return (
    <Section title={t("settings-remote-login-safety")}>
      {() => {
        const people = users();
        return (
          <Tiles fill>
            {[
              ...(people ? [people.me, ...people.others] : []).map(({ userName: account, realName }) => (
                <SystemTile
                  icon="user-round"
                  label={t("settings-remote-login-account-label", { account: realName || account })}
                  checked={data.accounts.includes(account)}
                  change={(allowed) => allowRemoteAccount(account, allowed)}
                />
              )),
              passwords ? (
                <SystemTile
                  icon="lock-keyhole"
                  label={t("settings-remote-login-passwords")}
                  checked={data.passwordLogin}
                  change={setRemotePasswords}
                  ask={allowPasswords}
                />
              ) : (
                <ManagedTile icon="lock-keyhole" label={t("settings-remote-login-passwords")} />
              ),
              <SystemTile
                icon="globe"
                label={t("settings-remote-login-public")}
                checked={data.publicNetworks}
                change={setRemoteOnPublicNetworks}
                ask={allowPublicNetworks}
              />,
            ]}
          </Tiles>
        );
      }}
    </Section>
  );
}

export function Remote() {
  return () => {
    const data = remoteLogin();
    const rules = policy()["remote-login"];
    if (computer().preview || data === null) return <Empty icon="terminal" title={t("settings-unavailable")} />;
    if (!data) return <Loading label={t("settings-remote-login")} />;
    const { enabled, publicNetworks, hostname } = data;
    const command = "ssh " + computer().login + "@" + hostname + ".local";
    return (
      <Sections>
        {enabled && <Command text={command} />}
        {() => (
          <Tiles fill>
            {rules.allowed ? (
              <SystemTile
                icon="terminal"
                label={t("settings-remote-login")}
                detail={
                  enabled && t(publicNetworks ? "settings-remote-login-on-everywhere" : "settings-remote-login-on-home")
                }
                checked={enabled}
                change={setRemoteLogin}
                ask={turnOn}
              />
            ) : (
              <ManagedTile icon="terminal" label={t("settings-remote-login")} />
            )}
            {enabled && (
              <NavTile
                icon="fingerprint"
                label={t("settings-remote-login-host-keys")}
                onClick={() => showHostKeys(data)}
              />
            )}
            {enabled && addresses() && (
              <NavTile icon="network" label={t("settings-remote-login-reachable")} value={addresses()} />
            )}
          </Tiles>
        )}
        {enabled && <Sessions />}
        {enabled &&
          (() => {
            const keys = authorizedKeys() ?? [];
            return (rules.allowed || keys.length > 0) && <AuthorizedKeys keys={keys} editable={rules.allowed} />;
          })}
        {enabled && rules.allowed && <Safety data={data} passwords={rules.passwords} />}
      </Sections>
    );
  };
}
