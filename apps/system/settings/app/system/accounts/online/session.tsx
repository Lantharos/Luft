import { copyText, createSignal, untrack } from "@lantharos/adler";
import { Button, Dialog, Group, LinkRow, openDialog, Spinner, SwitchRow, t } from "@lantharos/kontur";
import {
  answerSignIn,
  cancelSignIn,
  onSignInStep,
  openSignIn,
  readSignIn,
  setAccountServices,
  startSignIn,
  type Account,
  type Answer,
  type Credentials,
  type Provider,
  type Step,
} from "../../../commands";
import { field } from "../../../shared/form";
import { names, offered, pickServices } from "./services";

const CODE = 6;

/** Talks to whatever signs in, one step at a time, until it’s done or stopped. */
function createSession(finished: (account: string) => void) {
  const [phase, setPhase] = createSignal<Step | null>(null);
  const [noBrowser, setNoBrowser] = createSignal(false);
  let session = "";
  let opened = "";
  let stopped = false;

  const fail = (error: Error) => {
    if (!stopped) setPhase({ step: "failed", message: error.message });
  };
  const open = (url: string) => {
    setNoBrowser(false);
    openSignIn(url).catch(() => setNoBrowser(true));
  };
  const receive = (step: Step) => {
    if (stopped) return;
    if (step.step === "browser" && step.url !== opened) {
      opened = step.url;
      open(step.url);
    }
    setPhase(step);
    if (step.step === "done") finished(step.account);
  };
  onSignInStep((next) => {
    if (next.session === session) receive(next.step);
  });

  const start = async (provider: Provider, credentials: Credentials, account?: string) => {
    setPhase({ step: "working" });
    try {
      const id = await startSignIn(provider, credentials, account);
      if (stopped) return void cancelSignIn(id);
      session = id;
      const step = await readSignIn(id);
      if (session === id && untrack(phase)?.step === "working") receive(step);
    } catch (error) {
      fail(error as Error);
    }
  };
  const answer = (answer: Answer) => {
    setPhase({ step: "working" });
    answerSignIn(session, answer).catch(fail);
  };
  const again = () => {
    session = "";
    opened = "";
    setPhase(null);
  };
  const stop = () => {
    stopped = true;
    const step = untrack(phase)?.step;
    if (session && step !== "done" && step !== "failed") void cancelSignIn(session);
  };
  return { phase, noBrowser, open, start, answer, fail, again, stop };
}

const Text = ({ children }: { children: string }) => <view class="text-body">{children}</view>;

export function signIn(provider: Provider, existing?: Account) {
  const name = names[provider];
  const needsServer = provider === "caldav" || provider === "webdav" || provider === "nextcloud";
  openDialog((close) => {
    const user = field(
      t(provider === "icloud" ? "settings-accounts-apple-account" : "settings-accounts-user"),
      existing?.user,
    );
    const server = field(t("settings-accounts-server"), existing?.server ?? "");
    const password = field(t("settings-accounts-password"), "", { secret: true });
    const calendar = field(t("settings-accounts-app-specific-password"), "", { secret: true });
    const code = field(t("settings-accounts-code"));
    const picked = pickServices(provider, existing?.services ?? offered(provider));
    const [appPassword, setAppPassword] = createSignal(false);

    const needsPassword = () =>
      provider === "webdav" ||
      provider === "caldav" ||
      provider === "icloud" ||
      (provider === "nextcloud" && appPassword());
    const needsCalendar = () => !existing && provider === "icloud" && picked.get().includes("calendars");
    const session = createSession((account) => {
      if (!needsCalendar()) return close();
      setAccountServices(account, picked.get(), calendar.raw()).then(close, session.fail);
    });
    const { phase, answer } = session;

    const ready = () =>
      !!picked.get().length &&
      (!needsServer || !!server.get()) &&
      (!needsPassword() || (!!user.get() && !!password.raw())) &&
      (!needsCalendar() || !!calendar.raw());
    const start = () => {
      if (!ready()) return;
      const named = needsPassword();
      void session.start(
        provider,
        {
          services: picked.get(),
          server: needsServer ? server.get() : null,
          user: named ? user.get() : null,
          password: named ? password.raw() : null,
        },
        existing?.id,
      );
      password.set("");
    };
    const digits = () => code.get().replace(/\D/g, "");
    const confirmCode = () => {
      if (digits().length !== CODE) return;
      answer({ kind: "code", code: digits() });
      code.set("");
    };

    const form = () => (
      <>
        {!needsServer && provider !== "icloud" && (
          <view class="text-body text-muted">{t("settings-accounts-browser", { provider: name })}</view>
        )}
        {needsServer && server.render(start, true)}
        {provider === "nextcloud" && (
          <Group>
            <SwitchRow
              label={t("settings-accounts-use-app-password")}
              checked={appPassword}
              onChange={setAppPassword}
            />
          </Group>
        )}
        {() => needsPassword() && [user.render(start, !needsServer), password.render(start)]}
        {!existing && picked.render()}
        {() => needsCalendar() && calendar.render(start)}
      </>
    );

    const body = (step: Step) => {
      switch (step.step) {
        case "working":
        case "done":
          return (
            <view class="items-center gap-3">
              <Spinner />
              <Text>{t("settings-accounts-working", { provider: name })}</Text>
            </view>
          );
        case "approve":
          return <Text>{t("settings-accounts-approve")}</Text>;
        case "failed":
          return <view class="text-body text-danger">{step.message}</view>;
        case "code":
          return (
            <>
              <Text>{step.prompt}</Text>
              {code.render(confirmCode, true)}
            </>
          );
        case "phones":
          return (
            <>
              <Text>{t("settings-accounts-choose-phone")}</Text>
              <Group>
                {step.phones.map(({ id, number }) => (
                  <LinkRow icon="smartphone" label={number} onClick={() => answer({ kind: "phone", id })} />
                ))}
              </Group>
            </>
          );
        case "browser":
          return () => (
            <Text>
              {session.noBrowser()
                ? t("settings-accounts-no-browser")
                : t("settings-accounts-finish-in-browser", { provider: name })}
            </Text>
          );
      }
    };

    const actions = () => {
      const step = phase();
      if (!step)
        return (
          <Button
            primary
            label={t(needsPassword() ? "settings-accounts-sign-in" : "settings-accounts-continue-in-browser")}
            disabled={() => !ready()}
            onClick={start}
          />
        );
      if (step.step === "failed")
        return <Button primary label={t("settings-accounts-try-again")} onClick={session.again} />;
      if (step.step === "browser")
        return (
          <>
            <Button label={t("settings-accounts-copy-link")} onClick={() => copyText(step.url)} />
            <Button label={t("settings-accounts-open-again")} onClick={() => session.open(step.url)} />
          </>
        );
      if (step.step !== "code") return null;
      return (
        <>
          {!step.texted && <Button label={t("settings-accounts-text-me")} onClick={() => answer({ kind: "text" })} />}
          <Button
            primary
            disabled={() => digits().length !== CODE}
            label={t("settings-accounts-continue")}
            onClick={confirmCode}
          />
        </>
      );
    };

    return (
      <Dialog
        title={existing ? t("settings-accounts-sign-in-again-title", { account: existing.name }) : name}
        size="medium"
        onClose={() => {
          session.stop();
          close();
        }}
        actions={actions}
      >
        {() => {
          const step = phase();
          return step ? body(step) : form();
        }}
      </Dialog>
    );
  });
}
