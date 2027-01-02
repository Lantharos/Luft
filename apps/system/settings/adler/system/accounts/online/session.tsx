import { copyText, createEffect, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Button, Dialog, Group, LinkRow, openDialog, Spinner, SwitchRow, t } from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import { field } from "../../../shared/form";
import type { Account, Answer, Credentials, Provider, Step, StepUpdate } from "../types";
import { names, offered, pickServices } from "./services";

const CODE = 6;
const event = feed<StepUpdate>("settings.account.step");

/** Talks to whatever signs in, one step at a time, until it’s done or stopped. */
function createSession(finished: (account: string) => void) {
  const [phase, setPhase] = createSignal<Step | null>(null);
  const [noBrowser, setNoBrowser] = createSignal(false);
  let session = "";
  let opened = "";
  let cancelled = false;

  const fail = (message: string) => {
    if (!cancelled) setPhase({ step: "failed", message });
  };
  const open = (url: string) => {
    setNoBrowser(false);
    run("open", { url, token: null }, undefined, undefined, () => setNoBrowser(true));
  };
  const receive = (step: Step) => {
    if (cancelled) return;
    if (step.step === "browser" && step.url !== opened) {
      opened = step.url;
      open(step.url);
    }
    setPhase(step);
    if (step.step === "done") finished(step.account);
  };
  createEffect(() => {
    const next = event();
    if (session && next?.session === session) untrack(() => receive(next.step));
  });

  const start = (provider: Provider, credentials: Credentials, account?: string) => {
    setPhase({ step: "working" });
    run<string>(
      "signIn",
      { provider, credentials, account },
      (id) => {
        if (cancelled) return run("cancel", id);
        session = id;
        const current = event();
        if (current?.session === id) return receive(current.step);
        run<Step>(
          "step",
          id,
          (step) => {
            if (session === id && event()?.session !== id) receive(step);
          },
          undefined,
          fail,
        );
      },
      undefined,
      fail,
    );
  };
  const answer = (answer: Answer) => {
    setPhase({ step: "working" });
    run("answer", { session, answer }, undefined, undefined, fail);
  };
  const again = () => {
    session = "";
    opened = "";
    setPhase(null);
  };
  const stop = () => {
    cancelled = true;
    const step = untrack(phase)?.step;
    if (session && step !== "done" && step !== "failed") run("cancel", session);
  };
  return { phase, noBrowser, open, start, answer, fail, again, stop };
}

const Text = ({ children }: { children: string }) => <view class="text-body">{children}</view>;

export function signIn(provider: Provider, existing?: Account) {
  const name = names[provider];
  const needsServer = provider === "caldav" || provider === "webdav" || provider === "nextcloud";
  openDialog((close) => {
    const user = field(
      provider === "icloud" ? "settings-accounts-apple-account" : "settings-accounts-user",
      existing?.user,
    );
    const server = field("settings-accounts-server", existing?.server ?? "");
    const password = field("settings-accounts-password", "", { secret: true });
    const calendar = field("settings-accounts-app-specific-password", "", { secret: true });
    const code = field("settings-accounts-code");
    const picked = pickServices(provider, existing?.services ?? offered(provider));
    const [appPassword, setAppPassword] = createSignal(false);

    const needsPassword = () =>
      provider === "webdav" || provider === "caldav" || provider === "icloud" || (provider === "nextcloud" && appPassword());
    const needsCalendar = () => !existing && provider === "icloud" && picked.get().includes("calendars");
    const session = createSession((account) => {
      if (!needsCalendar()) return close();
      run(
        "services",
        { account, services: picked.get(), password: calendar.raw() },
        close,
        undefined,
        session.fail,
      );
    });
    const { phase, answer } = session;

    const ready = () =>
      !!picked.get().length &&
      (!needsServer || !!server.get()) &&
      (!needsPassword() || (!!user.get() && !!password.raw())) &&
      (!needsCalendar() || !!calendar.raw());
    const start = () => {
      if (!ready()) return;
      const credentials: Credentials = { services: picked.get() };
      if (needsServer) credentials.server = server.get();
      if (needsPassword()) {
        credentials.user = user.get();
        credentials.password = password.raw();
      }
      session.start(provider, credentials, existing?.id);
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
          {!step.texted && (
            <Button label={t("settings-accounts-text-me")} onClick={() => answer({ kind: "text" })} />
          )}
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
