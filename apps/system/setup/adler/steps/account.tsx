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
import { WALLPAPER } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";

const [name, setName] = createSignal("");
const [user, setUser] = createSignal<string | null>(null);
const [host, setHost] = createSignal<string | null>(null);
const [recovery, setRecovery] = createSignal(false);

const plain = (text: string) =>
  text
    .trim()
    .split(/\s+/)[0]!
    .normalize("NFD")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .toLowerCase();
const userName = createMemo(() => user() ?? plain(name()));
const hostName = createMemo(() => host() ?? (userName() ? userName() + "-laptop" : ""));

const openNames = () =>
  openDialog((close) => {
    const [typedUser, writeUser] = createSignal(untrack(userName));
    const [typedHost, writeHost] = createSignal(untrack(hostName));
    const save = () => {
      setUser(typedUser());
      setHost(typedHost());
      close();
    };
    return (
      <Dialog
        title={t("setup-account-names")}
        onClose={close}
        actions={<Button primary label={t("setup-done")} onClick={save} />}
      >
        <Labelled label={t("setup-account-user-name")}>
          <TextField autoFocus label={t("setup-account-user-name")} value={typedUser} onChange={writeUser} onSubmit={save} />
        </Labelled>
        <Labelled label={t("setup-account-computer-name")}>
          <TextField label={t("setup-account-computer-name")} value={typedHost} onChange={writeHost} onSubmit={save} />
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
        userName() && (
          <view
            class="absolute items-center justify-center gap-2 h-8 rounded-full"
            style={{ inset: [null, 12, 10, 12], color: "#ffffffc8", hover: { background: "#ffffff20" } }}
            accessibility={{ role: "button", label: t("setup-account-names") }}
            onClick={openNames}
          >
            <view class="min-w-0 text-caption truncate">
              {() => userName() + " · " + hostName()}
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
  const ready = () => !!name().trim() && password.ready();
  const submit = () => ready() && next();
  return (
    <Page
      title={t("setup-account-title")}
      actions={<Button primary label={t("setup-continue")} disabled={() => !ready()} onClick={submit} />}
    >
      <view class="items-stretch gap-6">
        <view class="shrink-0" style={{ width: 296 }}>
          <SignInPreview password={password.value} />
        </view>
        <view class="grow min-w-0 flex-col gap-3">
          <Labelled label={t("setup-account-full-name")}>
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
          <ToggleTile
            icon="key-round"
            label={t("setup-account-recovery")}
            detail={t("setup-account-recovery-why")}
            checked={recovery}
            onChange={setRecovery}
          />
        </view>
      </view>
    </Page>
  );
}
