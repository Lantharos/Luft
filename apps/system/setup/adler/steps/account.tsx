import { createMemo, createSignal, untrack } from "@lantharos/adler";
import {
  Avatar,
  Button,
  createNewPassword,
  Dialog,
  Icon,
  Labelled,
  openDialog,
  t,
  TextField,
  ToggleTile,
} from "@lantharos/kontur";
import { recoveryKey } from "../commands.ts";
import { keepKey } from "../dialogs/recoveryKey.tsx";
import { WALLPAPER } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";
import { createTask } from "../sample/app.ts";
import { box, createAccount, recoveryRequired, suggestHostname } from "../state/install.ts";

const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;
const COMPUTER_NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

const [typedName, setName] = createSignal<string | null>(null);
const [user, setUser] = createSignal<string | null>(null);
const [host, setHost] = createSignal<string | null>(null);
const [recovery, setRecovery] = createSignal(false);

const name = createMemo(() => typedName() ?? box()?.fullName ?? "");

/** The first name, in the letters a user name can have. */
const plain = (text: string) =>
  text
    .trim()
    .split(/\s+/)[0]!
    .normalize("NFD")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .toLowerCase()
    .replace(/^[^a-z_]+/, "");
const userName = createMemo(() => user() ?? plain(name()));
const hostName = createMemo(() => host() ?? suggestHostname(userName()));

const userProblem = (text: string) => !USER_NAME.test(text) && t("setup-account-user-name-invalid");
const hostProblem = (text: string) => !COMPUTER_NAME.test(text) && t("setup-account-computer-name-invalid");
const nameProblem = () => /[:,\n]/.test(name()) && t("setup-account-full-name-invalid");

const openNames = () =>
  openDialog((close) => {
    const [typedUser, writeUser] = createSignal(untrack(userName));
    const [typedHost, writeHost] = createSignal(untrack(hostName));
    const ready = () => !userProblem(typedUser()) && !hostProblem(typedHost());
    const save = () => {
      if (!ready()) return;
      setUser(typedUser());
      setHost(typedHost());
      close();
    };
    return (
      <Dialog
        title={t("setup-account-names")}
        onClose={close}
        actions={<Button primary label={t("setup-done")} disabled={() => !ready()} onClick={save} />}
      >
        <Labelled label={t("setup-account-user-name")} problem={() => typedUser() && userProblem(typedUser())}>
          <TextField
            autoFocus
            label={t("setup-account-user-name")}
            placeholder=""
            value={typedUser}
            onChange={writeUser}
            onSubmit={save}
          />
        </Labelled>
        <Labelled label={t("setup-account-computer-name")} problem={() => typedHost() && hostProblem(typedHost())}>
          <TextField
            label={t("setup-account-computer-name")}
            placeholder=""
            value={typedHost}
            onChange={writeHost}
            onSubmit={save}
          />
        </Labelled>
      </Dialog>
    );
  });

/** What signing in is going to look like. */
function SignInPreview({ password }: { password: () => string }) {
  return (
    <view class="grow flex-col items-center justify-center gap-3 overflow-hidden" style={{ radius: 12 }}>
      <image class="absolute inset-0 size-full" src={WALLPAPER} fit="cover" />
      <view class="absolute inset-0 bg-black/30" />
      {() =>
        name().trim() ? (
          <view class="rounded-full" style={{ round: true, background: "#ffffff30", color: "#ffffff" }}>
            <Avatar name={name()} size={76} />
          </view>
        ) : (
          <view class="size-[76px] rounded-full items-center justify-center" style={{ round: true, background: "#ffffff30" }}>
            <Icon name="user" size={34} color="#ffffff" />
          </view>
        )
      }
      <view class="text-title font-semibold truncate" style={{ color: "#ffffff", maxWidth: "88%", height: 26 }}>
        {name}
      </view>
      <view
        class="items-center rounded-full px-3.5"
        style={{ width: 176, height: 34, background: "#ffffff2e", color: "#ffffff" }}
      >
        <view class="truncate" style={{ fontSize: 15 }}>
          {() => "•".repeat(Math.min(18, password().length))}
        </view>
      </view>
      {() =>
        (userName() || name().trim()) && (
          <view
            class="absolute items-center justify-center gap-2 h-8 rounded-full"
            style={{ inset: [null, 12, 10, 12], color: "#ffffffc8", hover: { background: "#ffffff20" } }}
            accessibility={{ role: "button", label: t("setup-account-names") }}
            onClick={openNames}
          >
            <view class="min-w-0 text-caption truncate">
              {() => [userName(), hostName()].filter(Boolean).join(" · ")}
            </view>
            <Icon name="pencil" size={13} color="#ffffffc8" />
          </view>
        )
      }
    </view>
  );
}

/** Who uses the computer. */
export function Account() {
  const password = createNewPassword({
    label: t("setup-account-password"),
    confirm: t("setup-account-repeat"),
    mismatch: t("setup-account-mismatch"),
  });
  const named = () => !!name().trim() && !nameProblem() && !userProblem(userName()) && !hostProblem(hostName());
  const ready = () => named() && password.ready();
  const create = (recoveryKey: string) =>
    createAccount(
      { name: userName(), fullName: name().trim(), password: password.value(), recoveryKey },
      hostName(),
    );
  const creating = createTask(async () => {
    if (recoveryRequired() || recovery()) {
      const key = await recoveryKey();
      untrack(() => keepKey(key, () => create(key)));
    } else await create("");
  });
  const submit = () => ready() && void creating.run();
  return (
    <Page
      title={t("setup-account-title")}
      busy={creating.busy}
      actions={
        <Button
          primary
          label={t("setup-continue")}
          busy={creating.busy}
          disabled={() => !ready()}
          onClick={submit}
        />
      }
    >
      <view class="items-stretch gap-6">
        <view class="shrink-0" style={{ width: 296 }}>
          <SignInPreview password={password.value} />
        </view>
        <view class="grow min-w-0 flex-col gap-3">
          <Labelled label={t("setup-account-full-name")} problem={nameProblem}>
            <TextField
              autoFocus
              label={t("setup-account-full-name")}
              placeholder={t("setup-account-full-name-example")}
              value={name}
              onChange={setName}
              onSubmit={submit}
            />
          </Labelled>
          {password.fields(submit)}
          {() => (
            <ToggleTile
              icon="key-round"
              label={t("setup-account-recovery")}
              detail={t(recoveryRequired() ? "setup-account-recovery-required" : "setup-account-recovery-why")}
              checked={() => recoveryRequired() || recovery()}
              disabled={recoveryRequired}
              onChange={setRecovery}
            />
          )}
          {() => creating.error() && <view class="text-body text-danger px-4">{creating.error()}</view>}
        </view>
      </view>
    </Page>
  );
}
