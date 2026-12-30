import { copyText, feed } from "@lantharos/adler";
import { Button, Empty, Group, IconButton, Loading, NavTile, Row, Section, Sections, t, Tiles } from "@luft/kontur";
import { SystemTile } from "../../shared/controls";
import { confirm } from "../../shared/dialogs";
import { Hero } from "../../shared/hero";
import { computer } from "../../shared/system";
import { timestamp } from "../../shared/time";
import type { AuthorizedKey, Network, RemoteLogin, RemoteLoginPolicy, SshSession, Users } from "../../shared/types";
import { AuthorizedKeys, showHostKeys, text } from "./keys";

const remote = feed<RemoteLogin | null>("settings.remote");
const policy = feed<RemoteLoginPolicy>("settings.remote.policy");
const network = feed<Network | null>("settings.remote.network");
const users = feed<Users | null>("settings.remote.users");
const sessions = feed<SshSession[] | null>("settings.remote.sessions");
const authorized = feed<AuthorizedKey[] | null>("settings.authorized");

function allow(id: "turn-on" | "passwords" | "public", detail: string, action: string, op: string) {
  confirm({ title: text(id + "-title"), detail: text(detail), action, destructive: false, op, data: true });
}

const turnOn = () => allow("turn-on", "turn-on-description", t("settings-protection-turn-on"), "enabled");

function disconnect({ account, address, id }: SshSession) {
  confirm({
    title: text("disconnect-title", { account, address }),
    detail: text("disconnect-description"),
    action: text("disconnect"),
    op: "disconnect",
    data: id,
  });
}

function addresses() {
  const links = network();
  if (!links) return "";
  return [...links.wired, ...(links.wifi?.networks ?? [])]
    .flatMap(({ state, details }) =>
      state === "connected" && details ? [...details.ipv4, ...details.ipv6] : [],
    )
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
                <NavTile icon="lock-keyhole" label={text("passwords")} value={t("ui-row-managed")} />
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
    const rules = policy();
    if (computer().preview || data === null) return <Empty icon="terminal" title={t("settings-unavailable")} />;
    if (!data || !rules) return <Loading label={t("settings-remote-login")} />;
    const { enabled, publicNetworks, hostname } = data;
    const command = "ssh " + computer().login + "@" + hostname + ".local";
    return (
      <Sections>
        {enabled && (
          <Hero
            title={command}
            icon="terminal"
            detail={text(publicNetworks ? "on-everywhere" : "on-home")}
            action={<IconButton icon="copy" label={t("ui-edit-copy")} onClick={() => copyText(command)} />}
          />
        )}
        {() => (
          <Tiles fill>
            {rules.allowed ? (
              <SystemTile
                icon="terminal"
                label={t("settings-remote-login")}
                checked={enabled}
                op="enabled"
                ask={turnOn}
              />
            ) : (
              <NavTile icon="terminal" label={t("settings-remote-login")} value={t("ui-row-managed")} />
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
