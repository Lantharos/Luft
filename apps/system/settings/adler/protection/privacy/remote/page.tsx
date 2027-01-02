import { feed } from "@lantharos/adler/shell";
import { Button, Empty, Group, Loading, NavTile, Row, Section, Sections, t, Tiles } from "@lantharos/kontur";
import { SystemTile } from "../../../shared/controls";
import { confirm } from "../../../shared/dialogs";
import { ManagedTile } from "../../../shared/managed";
import { computer } from "../../../shared/system";
import { timestamp } from "../../../shared/time";
import type { Users } from "../../../system/accounts/types";
import type { Network } from "../../../connections/types";
import type { AuthorizedKey, RemoteLogin, SshSession } from "../types";
import { policy } from "../../../shell/visibility";
import { Command } from "./command";
import { AuthorizedKeys, showHostKeys, text } from "./keys";

const remote = feed<RemoteLogin | null>("settings.remote");
const network = feed<Network | null>("settings.remote.network");
const users = feed<Users | null>("settings.remote.users");
const sessions = feed<SshSession[] | null>("settings.remote.sessions");
const authorized = feed<AuthorizedKey[] | null>("settings.authorized");

function allow(id: "turn-on" | "passwords" | "public", detail: string, answer: string, op: string) {
  confirm({ title: text(id + "-title"), detail: text(detail), confirm: answer, destructive: false, op, data: true });
}

const turnOn = () => allow("turn-on", "turn-on-description", t("settings-protection-turn-on"), "enabled");

function disconnect({ account, address, id }: SshSession) {
  confirm({
    title: text("disconnect-title", { account, address }),
    detail: text("disconnect-description"),
    confirm: text("disconnect"),
    op: "disconnect",
    data: id,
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
    const items = sessions();
    if (!items?.length) return null;
    return (
      <Section title={text("sessions")}>
        <Group>
          {items.map((session) => (
            <Row
              label={text("session", { account: session.account, address: session.address })}
              detail={text("session-since", { when: timestamp(session.since) })}
            >
              <Button label={text("disconnect")} onClick={() => disconnect(session)} />
            </Row>
          ))}
        </Group>
      </Section>
    );
  };
}

function Safety({ data, passwords }: { data: RemoteLogin; passwords: boolean }) {
  return (
    <Section title={text("safety")}>
      {() => {
        const people = users();
        return (
          <Tiles fill>
            {[
              ...(people ? [people.me, ...people.others] : []).map(({ userName: account, realName }) => (
                <SystemTile
                  icon="user-round"
                  label={text("account-label", { account: realName || account })}
                  checked={data.accounts.includes(account)}
                  op="allow"
                  data={(allowed) => ({ account, allowed })}
                />
              )),
              passwords ? (
                <SystemTile
                  icon="lock-keyhole"
                  label={text("passwords")}
                  checked={data.passwordLogin}
                  op="passwords"
                  ask={() => allow("passwords", "passwords-warning", text("passwords-allow"), "passwords")}
                />
              ) : (
                <ManagedTile icon="lock-keyhole" label={text("passwords")} />
              ),
              <SystemTile
                icon="globe"
                label={text("public")}
                checked={data.publicNetworks}
                op="public"
                ask={() => allow("public", "public-warning", text("public-allow"), "public")}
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
    const data = remote();
    const rules = policy()!["remote-login"];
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
                detail={enabled && text(publicNetworks ? "on-everywhere" : "on-home")}
                checked={enabled}
                op="enabled"
                ask={turnOn}
              />
            ) : (
              <ManagedTile icon="terminal" label={t("settings-remote-login")} />
            )}
            {enabled && <NavTile icon="fingerprint" label={text("host-keys")} onClick={() => showHostKeys(data)} />}
            {enabled && addresses() && <NavTile icon="network" label={text("reachable")} value={addresses()} />}
          </Tiles>
        )}
        {enabled && <Sessions />}
        {enabled &&
          (() => {
            const keys = authorized() ?? [];
            return (rules.allowed || keys.length > 0) && <AuthorizedKeys keys={keys} editable={rules.allowed} />;
          })}
        {enabled && rules.allowed && <Safety data={data} passwords={rules.passwords} />}
      </Sections>
    );
  };
}
