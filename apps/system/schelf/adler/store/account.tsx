import { after, createEffect, createSignal, feed, onCleanup, open, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, dialogOpen, t } from "@luft/porcelain";
import { channelName } from "../../src/lib/account/channels.ts";
import { preview, type Response } from "./data.ts";
import type { Item } from "../catalog.ts";

interface Profile {
  notices: { ended: boolean; lost: { name: string; channel: string }[] };
  account?: { name: string; email: string };
  invitations: { app: string; name: string; channel: string; page: string }[];
}
interface Approval {
  page: string;
  code: string;
  intervalMs: number;
}
interface Result {
  state: "waiting" | "approved" | "declined" | "expired";
  intervalMs: number;
}
export const profile = feed<Response<Profile>>("schelf.profile");
const approval = feed<Response<Approval>>("schelf.approval");
const result = feed<Response<Result>>("schelf.signin-state");

export function observeProfile() {
  let first = true;
  createEffect(() => {
    const current = profile()?.data;
    if (!first || !current) return;
    first = false;
    if (current.account) post("schelf.refreshAccount", null);
  });
}

export function AccessNotice({ open }: { open: () => void }) {
  const [shown, show] = createSignal<Profile["notices"] | null>(null);
  let dismissed = false;
  createEffect(() => {
    const notices = profile()?.data?.notices;
    if (!notices || (!notices.ended && !notices.lost.length)) {
      dismissed = false;
      show(null);
    } else if (!dismissed && !dialogOpen()) show(notices);
  });
  return () => {
    const notice = shown();
    if (!notice) return null;
    const [first] = notice.lost;
    const title = !first
      ? t("account-ended")
      : notice.lost.length > 1
        ? t("account-lost-several")
        : t("account-lost", { name: first.name, channel: channelName(first.channel) });
    const dismiss = () => {
      dismissed = true;
      show(null);
      post("schelf.dismiss", null);
    };
    return (
      <Dialog
        title={title}
        onClose={dismiss}
        actions={
          <>
            <Button primary={!!first} label={t(first ? "ui-dialog-close" : "account-not-now")} onClick={dismiss} />
            {!first && (
              <Button
                primary
                label={t("account-sign-in-again")}
                onClick={() => {
                  dismiss();
                  open();
                }}
              />
            )}
          </>
        }
      >
        <view class="text-sm text-muted">{t(first ? "account-lost-description" : "account-ended-description")}</view>
      </Dialog>
    );
  };
}

export function Account({ show, developer }: { developer: () => void; show: (item: Item) => void }) {
  const [active, setActive] = createSignal<Approval | null>(null);
  const [error, setError] = createSignal("");
  const [waiting, setWaiting] = createSignal(false);
  let cancel: undefined | (() => void);
  const stop = () => {
    cancel?.();
    if (untrack(active) || untrack(waiting)) post("schelf.abort", null);
    setActive(null);
    setWaiting(false);
  };
  const poll = (ms: number) => {
    cancel = after(ms, () => post("schelf.poll", ms));
  };
  const refresh = (topic: string) => {
    setWaiting(true);
    post(topic, null);
  };
  const begin = () => {
    setError("");
    setWaiting(true);
    post("schelf.signin", null);
  };
  const previousApproval = untrack(approval);
  const previousResult = untrack(result);
  const previousProfile = untrack(profile);
  createEffect(() => {
    const response = approval();
    if (!response || response === previousApproval || !untrack(waiting)) return;
    setWaiting(false);
    if (response.error) setError(response.error);
    if (response.data) {
      setActive(response.data);
      if (response.data.page.startsWith("https://")) open(response.data.page);
      poll(response.data.intervalMs);
    }
  });
  createEffect(() => {
    const response = result();
    if (!response || response === previousResult || !untrack(active)) return;
    if (response.data?.state === "waiting") return poll(response.data.intervalMs);
    setActive(null);
    if (response.error) setError(response.error);
    else if (response.data?.state !== "approved") setError(t("account-" + response.data?.state));
  });
  createEffect(() => {
    const response = profile();
    if (response && response !== previousProfile) {
      setWaiting(false);
      setError(response.error ?? "");
    }
  });
  if (!untrack(preview) && untrack(profile)) post("schelf.account", null);
  onCleanup(stop);
  return (
    <view class="flex-col pt-8 gap-5">
      {() => {
        const current = profile()?.data;
        const pending = active();
        if (current?.account) {
          return (
            <>
              <view class="items-center gap-4">
                <Icon name="user-info" size={40} />
                <view class="flex-col gap-1 grow">
                  <view class="text-xl font-semibold">{current.account.name}</view>
                  <view class="text-sm text-muted">{current.account.email}</view>
                </view>
                <Button
                  label={t("account-sign-out")}
                  busy={waiting}
                  onClick={() => {
                    setWaiting(true);
                    post("schelf.signout", null);
                  }}
                />
              </view>
              <view class="gap-2">
                <Button label={t("app-developer")} onClick={developer} />
                <Button
                  label={t("store-refresh-account")}
                  disabled={waiting}
                  onClick={() => refresh("schelf.refreshAccount")}
                />
                {!!current.notices.lost.length && (
                  <Button label={t("ui-toast-dismiss")} disabled={waiting} onClick={() => refresh("schelf.dismiss")} />
                )}
              </view>
              {current.notices.lost.map(({ name, channel }) => (
                <view class="text-sm text-muted">{t("account-lost", { name, channel })}</view>
              ))}
              {!!current.notices.lost.length && <view class="text-sm text-muted">{t("account-lost-description")}</view>}
              {!current.invitations.length && <view class="text-muted text-sm">{t("account-no-invitations")}</view>}
              {current.invitations.map((invite) => (
                <view
                  class="items-center rounded-xl px-3 py-3 hover:bg-hover gap-3"
                  accessibility={{ role: "button", label: invite.name }}
                  onClick={() =>
                    show({
                      id: invite.app,
                      name: invite.name,
                      summary: invite.channel,
                      description: "",
                      icon: "",
                      kind: "app",
                      categories: [],
                      keywords: [],
                    })
                  }
                >
                  <view class="grow font-medium">{invite.name}</view>
                  <view class="text-muted">{invite.channel}</view>
                  <Icon name="go-next" size={16} />
                </view>
              ))}
            </>
          );
        }
        return (
          <view class="flex-col items-center gap-4 pt-6">
            <Icon name="user-info" size={44} />
            <view class="text-xl font-semibold">
              {t(pending ? "account-approve-title" : current?.notices.ended ? "account-ended" : "account-sign-in-title")}
            </view>
            <view class="text-muted text-sm">
              {t(preview() ? "store-preview" : pending ? "account-approve-description" : "account-sign-in-description")}
            </view>
            {pending ? (
              <>
                <view class="text-[26px] font-semibold">{pending.code}</view>
                <view class="gap-2">
                  <Button label={t("ui-dialog-cancel")} onClick={stop} />
                  {pending.page.startsWith("https://") && (
                    <Button label={t("account-open-page")} onClick={() => open(pending.page)} primary />
                  )}
                </view>
              </>
            ) : (
              <Button
                primary
                label={t("account-sign-in")}
                onClick={begin}
                busy={waiting}
                disabled={() => !!preview() || !profile()}
              />
            )}
          </view>
        );
      }}
      {() => error() && <view class="text-muted text-sm">{error()}</view>}
    </view>
  );
}
