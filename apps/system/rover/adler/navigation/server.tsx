import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import {
  Button,
  colors,
  Dialog,
  Icon,
  IconButton,
  NavItem,
  SidebarItem,
  Scroll,
  Switch,
  TextField,
  t,
} from "@luft/kontur";

interface Server {
  name: string;
  uri: string;
}
type Prompt = { id: number; message: string } & (
  | {
      kind: "password";
      user: string;
      domain: string;
      needsUser: boolean;
      needsPassword: boolean;
      needsDomain: boolean;
      anonymous: boolean;
      saving: boolean;
    }
  | { kind: "question"; choices: string[] }
  | { kind: "done" }
);

const servers = feed<[string[] | null, Server[] | null]>("rover.servers");
const nearby = feed<Server[]>("rover.nearby");
const [visible, show] = createSignal(false);
const [busy, connecting] = createSignal(false);

export function openServer() {
  show(true);
  post("rover.nearby", null);
}
function connect(uri: string, keep: boolean) {
  if (!busy() && uri.trim()) {
    connecting(true);
    post("rover.connect", [uri.trim(), keep]);
  }
}

export function SavedServers({ active }: { active: () => string | undefined }) {
  return () =>
    servers()?.[1]?.map((server) => (
      <view class="items-center">
        <view class="grow min-w-0 flex-col">
          <SidebarItem
            icon="server"
            label={server.name}
            selected={() => active() === server.uri}
            onClick={() => connect(server.uri, true)}
          />
        </view>
        <IconButton
          icon="x"
          label={t("rover-sidebar-remove-named", { name: server.name })}
          onClick={() => post("rover.forget", [server.uri, true])}
        />
      </view>
    ));
}

export function ServerDialogs() {
  const prompts = feed<Prompt>("rover.prompt");
  const connected = feed<[string, boolean]>("rover.connected");
  const failure = feed<string[]>("rover.locationError");
  const [ask, setAsk] = createSignal<Prompt | null>(null);
  const finish = () => {
    show(false);
    connecting(false);
  };
  createEffect(() => {
    const value = connected();
    if (value) {
      finish();
      post("rover.remember", value);
    }
  });
  createEffect(() => {
    if (failure()) finish();
  });
  createEffect(() => {
    const prompt = prompts();
    if (prompt) setAsk(prompt.kind === "done" ? null : prompt);
  });
  return () => {
    const prompt = ask();
    return prompt ? untrack(() => authentication(prompt, () => setAsk(null))) : visible() && <ServerDialog />;
  };
}

function ServerDialog() {
  const [address, setAddress] = createSignal("");
  const [keep, setKeep] = createSignal(false);
  const submit = () => connect(address(), keep());
  const close = () => {
    if (busy()) post("rover.stopConnecting", null);
    connecting(false);
    show(false);
  };
  return (
    <Dialog
      title={t("rover-connect-title")}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button primary label={t("rover-connect")} busy={busy} disabled={() => !address().trim()} onClick={submit} />
        </>
      }
    >
      <view class="shrink-0 flex-col gap-2">
        <TextField
          leading={<Icon name="network-server" size={17} color={colors.muted} />}
          label={t("rover-connect-address")}
          placeholder={t("rover-connect-address-example")}
          value={address}
          onChange={setAddress}
          autoFocus
          onSubmit={submit}
        />
        <view class="text-muted text-caption">{t("rover-connect-protocols")}</view>
      </view>
      <view class="items-center justify-between text-body">
        {t("rover-connect-keep")}
        <Switch label={t("rover-connect-keep")} checked={keep} onChange={setKeep} />
      </view>
      {() => {
        const recent = servers()?.[0] ?? [],
          found = nearby() ?? [];
        const count = recent.length + found.length;
        if (!count) return null;
        return (
          <view
            class="flex-col"
            style={{ height: Math.min(196, count * 36 + (recent.length ? 28 : 0) + (found.length ? 28 : 0)) }}
          >
            <Scroll>
              {!!recent.length && <view class="text-body font-semibold h-7">{t("rover-connect-recent")}</view>}
              {recent.map((uri) => (
                <view class="items-center">
                  <view class="grow min-w-0 flex-col">
                    <NavItem icon="server" label={uri} onClick={() => setAddress(uri)} />
                  </view>
                  <IconButton
                    icon="x"
                    label={t("rover-connect-forget", { address: uri })}
                    onClick={() => post("rover.forget", [uri, false])}
                  />
                </view>
              ))}
              {!!found.length && <view class="text-body font-semibold h-7">{t("rover-connect-nearby")}</view>}
              {found.map((server) => (
                <NavItem icon="network-server" label={server.name} onClick={() => setAddress(server.uri)} />
              ))}
            </Scroll>
          </view>
        );
      }}
    </Dialog>
  );
}

function authentication(prompt: Prompt, close: () => void) {
  const send = (args: object) => {
    post("rover.answer", { id: prompt.id, anonymous: false, remember: false, cancelled: false, ...args });
    close();
  };
  const cancel = () => {
    show(false);
    connecting(false);
    post("rover.stopConnecting", null);
    send({ cancelled: true });
  };
  if (prompt.kind === "done") return null;
  if (prompt.kind === "question")
    return (
      <Dialog title={t("rover-connect-title")} onClose={cancel}>
        <view class="text-body">{prompt.message}</view>
        <view class="flex-col gap-2">
          {prompt.choices.map((label, choice) => (
            <Button label={label} onClick={() => send({ choice })} />
          ))}
        </view>
      </Dialog>
    );
  const [user, setUser] = createSignal(prompt.user),
    [domain, setDomain] = createSignal(prompt.domain);
  const [password, setPassword] = createSignal(""),
    [anonymous, guest] = createSignal(false),
    [remember, save] = createSignal(false);
  const submit = () =>
    send(
      anonymous()
        ? { anonymous: true }
        : { user: user(), domain: domain(), password: password(), remember: remember() },
    );
  return (
    <Dialog
      title={t("rover-ask-title")}
      onClose={cancel}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={cancel} />
          <Button primary label={t("rover-connect")} onClick={submit} />
        </>
      }
    >
      <view class="text-body">{prompt.message}</view>
      {prompt.anonymous && (
        <view class="items-center justify-between text-body">
          {t("rover-ask-as-guest")}
          <Switch label={t("rover-ask-as-guest")} checked={anonymous} onChange={guest} />
        </view>
      )}
      {() =>
        !anonymous() && (
          <view class="flex-col gap-3">
            {prompt.needsUser && (
              <TextField
                label={t("rover-ask-username")}
                placeholder={t("rover-ask-username")}
                value={user}
                onChange={setUser}
              />
            )}
            {prompt.needsDomain && (
              <TextField
                label={t("rover-ask-domain")}
                placeholder={t("rover-ask-domain")}
                value={domain}
                onChange={setDomain}
              />
            )}
            {prompt.needsPassword && (
              <TextField
                secret
                label={t("rover-ask-password")}
                placeholder={t("rover-ask-password")}
                value={password}
                onChange={setPassword}
                onSubmit={submit}
              />
            )}
            {prompt.saving && (
              <view class="items-center justify-between text-body">
                {t("rover-ask-remember")}
                <Switch label={t("rover-ask-remember")} checked={remember} onChange={save} />
              </view>
            )}
          </view>
        )
      }
    </Dialog>
  );
}
