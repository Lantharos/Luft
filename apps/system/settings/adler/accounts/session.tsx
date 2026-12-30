import { copyText, createEffect, createSignal, feed, untrack } from "@lantharos/adler";
import { Button, Dialog, Spinner, Switch, t } from "@luft/porcelain";
import type { Account, Answer, Credentials, Provider, Service, Step, StepUpdate } from "../../src/lib/bindings";
import { row } from "../controls";
import { navigation, setDialog } from "../sections/shared";
import { field, run, close, scroll } from "../connections/common";

export const names: Record<Provider, string> = {
  icloud: "iCloud",
  google: "Google",
  dropbox: "Dropbox",
  nextcloud: "Nextcloud",
  webdav: "WebDAV",
  caldav: "CalDAV",
};
export function offered(provider: Provider): Service[] {
  if (provider === "caldav") return ["calendars"];
  if (provider === "webdav" || provider === "dropbox") return ["files"];
  return ["files", "calendars"];
}
export function services(provider: Provider, selected: Service[]) {
  const [get, set] = createSignal<Service[]>(selected);
  const render = () =>
    offered(provider).map((service) => {
      const label = t("settings-accounts-use-" + service);
      return row(
        label,
        <Switch
          label={label}
          checked={() => get().includes(service)}
          onChange={(checked) => set((current) => (checked ? [...current, service] : current.filter((s) => s !== service)))}
        />,
      );
    });
  return { get, render };
}

export function signIn(provider: Provider, again?: Account) {
  const name = names[provider];
  const title = again ? t("settings-accounts-sign-in-again-title", { account: again.name }) : name;
  setDialog(() => () => {
    const username = field(provider === "icloud" ? "settings-accounts-apple-account" : "settings-accounts-user", again?.user);
    const server = field("settings-accounts-server", again?.server ?? "");
    const password = field("settings-accounts-password", "", true);
    const calendar = field("settings-accounts-app-specific-password", "", true);
    const code = field("settings-accounts-code", "", true);
    const picked = services(provider, again?.services ?? offered(provider));
    const [appPassword, setAppPassword] = createSignal(false);
    const [phase, setPhase] = createSignal<Step | null>(null);
    const [browserError, setBrowserError] = createSignal(false);
    const event = feed<StepUpdate>("settings.account.step");
    const needServer = ["caldav", "webdav", "nextcloud"].includes(provider);
    const needPassword = () => ["webdav", "caldav", "icloud"].includes(provider) || (provider === "nextcloud" && appPassword());
    const calendarPassword = () => !again && provider === "icloud" && picked.get().includes("calendars");
    const valid = () =>
      !!picked.get().length &&
      (!needServer || !!server.get().trim()) &&
      (!needPassword() || (!!username.get().trim() && !!password.get())) &&
      (!calendarPassword() || !!calendar.get());
    let session = "";
    let opened = "";
    let cancelled = false;
    const failed = (message: string) => {
      if (!cancelled) setPhase({ step: "failed", message });
    };
    const stop = () => {
      cancelled = true;
      if (session && !["done", "failed"].includes(phase()?.step ?? "")) run("cancel", session);
      close();
    };
    function open(url: string) {
      setBrowserError(false);
      run("open", { url, token: null }, undefined, undefined, () => setBrowserError(true));
    }
    function receive(step: Step) {
      if (cancelled) return;
      if (step.step === "done") {
        if (calendarPassword())
          run(
            "services",
            { account: step.account, services: picked.get(), password: calendar.get() },
            () => {
              if (!cancelled) close();
            },
            undefined,
            failed,
          );
        else close();
      }
      if (step.step === "browser" && step.url !== opened) {
        opened = step.url;
        open(step.url);
      }
      if (step.step === "code") code.set("");
      setPhase(step);
    }
    createEffect(() => {
      const next = event();
      if (session && next?.session === session) untrack(() => receive(next.step));
    });
    function start() {
      if (!valid()) return;
      const credentials: Credentials = { services: picked.get() };
      if (needServer) credentials.server = server.get().trim();
      if (needPassword()) {
        credentials.user = username.get().trim();
        credentials.password = password.get();
      }
      setPhase({ step: "working" });
      run<string>(
        "signIn",
        { provider, credentials, account: again?.id },
        (id) => {
          if (cancelled) return run("cancel", id);
          session = id;
          const current = event();
          if (current?.session === id) receive(current.step);
          else
            run<Step>(
              "step",
              id,
              (step) => {
                if (session === id && event()?.session !== id) receive(step);
              },
              undefined,
              failed,
            );
        },
        undefined,
        failed,
      );
      password.set("");
    }
    function answer(answer: Answer) {
      setPhase({ step: "working" });
      run("answer", { session, answer }, undefined, undefined, failed);
      code.set("");
    }
    const digits = () => code.get().replace(/\D/g, "");
    return (
      <Dialog
        title={title}
        onClose={stop}
        size="medium"
        actions={() => {
          const step = phase();
          if (!step)
            return (
              <Button
                primary
                label={t(needPassword() ? "settings-accounts-sign-in" : "settings-accounts-continue-in-browser")}
                disabled={() => !valid()}
                onClick={start}
              />
            );
          if (step.step === "code")
            return (
              <Button
                primary
                disabled={() => digits().length !== 6}
                label={t("settings-accounts-continue")}
                onClick={() => answer({ kind: "code", code: digits() })}
              />
            );
          if (step.step === "failed")
            return (
              <Button
                primary
                label={t("settings-accounts-try-again")}
                onClick={() => {
                  session = "";
                  opened = "";
                  setPhase(null);
                }}
              />
            );
        }}
      >
        {() => {
          const step = phase();
          if (!step) {
            const details = (
              <>
                {needServer && server.render()}
                {provider === "nextcloud" &&
                  row(
                    t("settings-accounts-use-app-password"),
                    <Switch label={t("settings-accounts-use-app-password")} checked={appPassword} onChange={setAppPassword} />,
                  )}
                {() => needPassword() && [username.render(), password.render()]}
                {!again && offered(provider).length > 1 && <view class="flex-col">{picked.render()}</view>}
                {() => calendarPassword() && calendar.render()}
              </>
            );
            return needServer || provider === "icloud" ? (
              scroll(details, provider === "icloud" || provider === "nextcloud" ? 350 : 239)
            ) : (
              <>
                <view class="text-sm text-muted">{t("settings-accounts-browser", { provider: name })}</view>
                {details}
              </>
            );
          }
          switch (step.step) {
            case "working":
            case "done":
              return (
                <view class="items-center gap-3">
                  <Spinner />
                  <view>{t("settings-accounts-working", { provider: name })}</view>
                </view>
              );
            case "approve":
              return <view>{t("settings-accounts-approve")}</view>;
            case "failed":
              return <view>{step.message}</view>;
            case "code":
              return (
                <>
                  <view>{step.prompt}</view>
                  {code.render()}
                  {!step.texted && <Button label={t("settings-accounts-text-me")} onClick={() => answer({ kind: "text" })} />}
                </>
              );
            case "phones":
              return (
                <>
                  <view>{t("settings-accounts-choose-phone")}</view>
                  {step.phones.map((p) => navigation(p.number, "smartphone", () => answer({ kind: "phone", id: p.id })))}
                </>
              );
            case "browser":
              return (
                <>
                  <view>
                    {() =>
                      browserError()
                        ? t("settings-accounts-no-browser")
                        : t("settings-accounts-finish-in-browser", { provider: name })
                    }
                  </view>
                  <view class="items-center gap-2">
                    <Button label={t("settings-accounts-open-again")} onClick={() => open(step.url)} />
                    <Button label={t("settings-accounts-copy-link")} onClick={() => copyText(step.url)} />
                  </view>
                </>
              );
          }
        }}
      </Dialog>
    );
  });
}
