import { createEffect, createSignal, createTask, onCleanup, open } from "@lantharos/adler";
import { Button, Dialog, dialogOpen, IconButton, NavItem, Scroll, Spinner, t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import {
  cancelSignIn,
  dismissNotices,
  preview,
  profile,
  refreshAccount,
  signIn,
  signOut,
  type AccountState,
  type Notices,
  type SignInCode,
} from "../commands.ts";
import type { DeveloperSession } from "../developer/session.ts";
import { channelName } from "./channels.ts";

/** Says once what happened to the account, such as a channel it was taken off. */
export function AccessNotice({ signIn }: { signIn: () => void }) {
  const [shown, show] = createSignal<Notices | null>(null);
  let dismissed = false;
  createEffect(() => {
    const notices = profile()?.notices;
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
      void dismissNotices();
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
                  signIn();
                }}
              />
            )}
          </>
        }
      >
        <view class="text-body text-muted">{t(first ? "account-lost-description" : "account-ended-description")}</view>
      </Dialog>
    );
  };
}

const isWeb = (page: string) => page.startsWith("https://");

interface BelongingsProps {
  invitations: AccountState["invitations"];
  session: DeveloperSession;
  show: (item: Item) => void;
}

/** The publishers someone belongs to, and the apps they were invited to. */
function Belongings({ invitations, session, show }: BelongingsProps) {
  return () => {
    const publishers = session.publishers();
    const lookup = session.lookup();
    const count = publishers.length + invitations.length;
    return (
      <>
        {lookup?.problem() && (
          <view class="items-center gap-3">
            <view class="grow min-w-0 text-body">{lookup.problem()}</view>
            <Button label={t("account-try-again")} onClick={lookup.refresh} />
          </view>
        )}
        {count ? (
          <view class="flex-col" style={{ height: Math.min(270, count * 48) }}>
            <Scroll>
              {publishers.map((publisher) => (
                <NavItem
                  icon={publisher.kind === "person" ? "user-round" : "building-2"}
                  label={publisher.name}
                  detail={t(`developer-role-${publisher.role}`)}
                  selected={session.active() && publisher.id === session.publisher()?.id}
                  onClick={() => session.choose(publisher)}
                />
              ))}
              {invitations.map(({ app, name, channel }) => (
                <NavItem
                  icon="app-window"
                  label={name}
                  detail={channelName(channel)}
                  onClick={() => show({ id: app, name, summary: channel, kind: "app" })}
                />
              ))}
            </Scroll>
          </view>
        ) : lookup?.loading() ? (
          <Spinner />
        ) : (
          <view class="text-muted text-body">{t("account-no-invitations")}</view>
        )}
      </>
    );
  };
}

interface AccountDialogProps {
  session: DeveloperSession;
  show: (item: Item) => void;
}

export function AccountDialog({ session, show }: AccountDialogProps) {
  const [approval, approve] = createSignal<SignInCode | null>(null);
  const working = createTask((work: () => Promise<void>) => work());
  const { error } = working;
  const waiting = () => working.busy() && !approval();
  const begin = async () => {
    try {
      const ended = await signIn((code) => {
        approve(code);
        if (isWeb(code.page)) open(code.page);
      });
      if (ended === "declined" || ended === "expired") throw new Error(t(`account-${ended}`));
    } finally {
      approve(null);
    }
  };
  onCleanup(() => void cancelSignIn());

  const signedIn = ({ invitations, notices }: AccountState, email: string) => (
    <>
      <view class="items-center gap-2">
        <view class="grow min-w-0 text-body text-muted truncate">{email}</view>
        <IconButton
          icon="view-refresh"
          label={t("store-refresh-account")}
          disabled={waiting}
          onClick={() => {
            void working.run(refreshAccount);
            session.lookup()?.refresh();
          }}
        />
      </view>
      <Belongings invitations={invitations} session={session} show={show} />
      {notices.lost.map(({ name, channel }) => (
        <view class="text-body text-muted">{t("account-lost", { name, channel: channelName(channel) })}</view>
      ))}
      {!!notices.lost.length && (
        <Button
          label={t("ui-toast-dismiss")}
          disabled={waiting}
          onClick={() => void working.run(dismissNotices)}
        />
      )}
    </>
  );
  const signedOut = (code: SignInCode | null) => (
    <>
      <view class="text-muted text-body">
        {t(preview() ? "store-preview" : code ? "account-approve-description" : "account-sign-in-description")}
      </view>
      {code && <view class="text-page font-semibold">{code.code}</view>}
    </>
  );
  return () => {
    const state = profile();
    const code = approval();
    const user = state?.account;
    const title = user
      ? user.name || user.email
      : t(code ? "account-approve-title" : state?.notices.ended ? "account-ended" : "account-sign-in-title");
    return (
      <Dialog
        title={title}
        onClose={session.close}
        actions={
          user ? (
            <>
              <Button label={t("account-sign-out")} busy={waiting} onClick={() => void working.run(signOut)} />
              <Button label={t("account-done")} primary onClick={session.close} />
            </>
          ) : (
            <>
              <Button label={t("account-cancel")} onClick={session.close} />
              {!code ? (
                <Button
                  primary
                  label={t("account-sign-in")}
                  onClick={() => void working.run(begin)}
                  busy={waiting}
                  disabled={() => preview() || !profile()}
                />
              ) : (
                isWeb(code.page) && (
                  <Button label={t("account-open-page")} onClick={() => open(code.page)} primary />
                )
              )}
            </>
          )
        }
      >
        {user && state ? signedIn(state, user.email) : signedOut(code)}
        {() => error() && <view class="text-muted text-body">{error()!.message}</view>}
      </Dialog>
    );
  };
}
