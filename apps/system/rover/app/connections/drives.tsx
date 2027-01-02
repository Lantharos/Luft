import { createEffect, createSignal, createTask, open, untrack } from "@lantharos/adler";
import {
  Button,
  Dialog,
  IconButton,
  NavTile,
  openDialog,
  SidebarItem,
  Spinner,
  Tiles,
  bytes,
  t,
} from "@lantharos/kontur";
import {
  cloudDrives,
  dismissConflict,
  lookInCloud,
  onCloudChanged,
  onSignInStep,
  refresh,
  signInToGoogle,
  stopSigningIn,
  type Drive,
  type Step,
  type Usage,
} from "../commands.ts";
import { path, uri } from "../folder/entries.ts";
import type { Browser } from "../model.ts";
import type { Tabs } from "../navigation/tabs.tsx";
import { cloudAction } from "./action.ts";

export function quota(usage?: Usage | null) {
  if (!usage?.total) return;
  const total = bytes(usage.total);
  return {
    fraction: usage.used / usage.total,
    total,
    low: usage.used >= usage.total * 0.9,
    label: t("rover-drive-summary", { free: bytes(Math.max(0, usage.total - usage.used)), total }),
  };
}

const [pending, waitFor] = createSignal("");
export const holding = (file: string) => cloudDrives()?.find((d) => d.path === file || file.startsWith(d.path + "/"));

export function addAccount() {
  openDialog((close) => (
    <Dialog title={t("rover-cloud-add-account")} onClose={close}>
      <Tiles>
        <NavTile
          label={t("rover-cloud-add-google")}
          icon="cloud"
          onClick={() => {
            close();
            openDialog((close) => <GoogleSignIn close={close} />);
          }}
        />
        <NavTile
          label={t("rover-cloud-add-other")}
          icon="plus"
          onClick={() => {
            close();
            open("luft-settings:accounts/add");
          }}
        />
      </Tiles>
    </Dialog>
  ));
}

function GoogleSignIn({ close }: { close: () => void }) {
  const [session, setSession] = createSignal("");
  const [browser, browse] = createSignal("");
  const [problem, report] = createSignal("");
  const cancel = () => {
    if (session()) void stopSigningIn(session());
    close();
  };
  const follow = (step: Step) => {
    if (step.step === "browser" && browser() !== step.url) {
      browse(step.url);
      open(step.url);
    }
    if (step.step === "done") {
      waitFor(step.account);
      close();
    }
    if (step.step === "failed") {
      report(step.message);
      setSession("");
      browse("");
    }
  };
  onSignInStep((update) => {
    if (update.session === session()) follow(update.step);
  });
  const signIn = createTask(async () => {
    report("");
    const { session, step } = await signInToGoogle();
    follow(step);
    setSession(session);
  });
  const wrong = () => signIn.error()?.message ?? problem();
  void signIn.run();
  return (
    <Dialog
      title={t("rover-google-working-title")}
      onClose={() => !signIn.busy() && cancel()}
      actions={
        <>
          <Button disabled={signIn.busy} label={t("ui-dialog-cancel")} onClick={cancel} />
          {() =>
            wrong() ? (
              <Button primary label={t("rover-cloud-try-again")} onClick={signIn.run} />
            ) : (
              browser() && <Button primary label={t("rover-google-browser-again")} onClick={() => open(browser())} />
            )
          }
        </>
      }
    >
      {() =>
        wrong() ? (
          <view class="text-body text-danger">{wrong()}</view>
        ) : (
          <view class="gap-3 items-center">
            <Spinner />
            <view class="grow w-0 text-body text-muted">
              {() => t(browser() ? "rover-google-browser-description" : "rover-cloud-connecting")}
            </view>
          </view>
        )
      }
    </Dialog>
  );
}

function status(d: Drive): string {
  if (d.state === "offline") return t(d.kept.length ? "rover-cloud-offline-kept" : "rover-cloud-offline");
  if (d.state === "connecting") return t("rover-cloud-connecting");
  if (d.state === "signInAgain") return t("rover-cloud-sign-in-again");
  if (d.state === "problem") return d.problem ?? t("rover-cloud-not-connected");
  if (d.paused) return t(`rover-cloud-paused-${d.paused}`);
  if (d.syncing) return t("rover-cloud-syncing-changes", { count: d.syncing });
  return "";
}

const showDrive = (app: Browser, drive: Drive) =>
  openDialog((close) => {
    const current = () => cloudDrives()?.find(({ account }) => account === drive.account) ?? drive;
    return (
      <Dialog
        title={drive.name}
        onClose={close}
        actions={() =>
          current().state === "signInAgain" && (
            <Button
              primary
              label={t("rover-cloud-sign-in-again")}
              onClick={() => {
                close();
                open("luft-settings:accounts");
              }}
            />
          )
        }
      >
        {() => {
          const { conflicts, path: root, state } = current();
          const standing = state !== "signInAgain" && status(current());
          return (
            <>
              {standing && <view class="text-body text-muted">{standing}</view>}
              {conflicts.map(({ path, copy }) => (
                <view class="flex-col gap-3 rounded-group bg-raised p-3.5">
                  <view class="text-body">
                    {t("rover-cloud-conflict", {
                      file: path.split("/").at(-1)!,
                      copy: copy.split("/").at(-1)!,
                      provider: drive.name,
                    })}
                  </view>
                  <view class="justify-end gap-2">
                    <Button
                      label={t("ui-toast-dismiss")}
                      onClick={() => cloudAction(app, dismissConflict(drive.account, copy))}
                    />
                    <Button
                      label={t("rover-cloud-conflict-show")}
                      onClick={() => {
                        close();
                        app.visit(uri(`${root}/${copy}`.slice(0, `${root}/${copy}`.lastIndexOf("/"))));
                      }}
                    />
                  </view>
                </view>
              ))}
            </>
          );
        }}
      </Dialog>
    );
  });

export function CloudDrives({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const current = () => path({ uri: app.location() ?? "" });
  const look = () => {
    const folder = current();
    const drive = holding(folder);
    if (drive) void lookInCloud(folder, drive.provider === "google");
  };
  createEffect(() => {
    app.entries();
    look();
  });
  onCloudChanged((paths) => {
    if (paths.includes(current())) void refresh();
  });
  createEffect(() => {
    const connected = cloudDrives()?.find((d) => pending() === d.account && d.state === "ready");
    if (connected) {
      waitFor("");
      untrack(() => app.visit(uri(connected.path)));
    }
  });
  return () =>
    cloudDrives()?.map((d) => (
      <view class="items-center shrink-0">
        <view
          class="grow min-w-0 flex-col"
          onFiles={app.dropTarget(uri(d.path), () => app.visit(uri(d.path)))}
          onMiddleClick={() => tabs.add({ uri: uri(d.path), name: d.name, icon: "cloud" })}
        >
          <SidebarItem
            icon={d.state === "offline" ? "cloud-off" : "cloud"}
            label={d.name}
            meter={quota(d.usage)}
            selected={() => holding(current()) === d}
            onClick={() => (d.state === "ready" || d.state === "offline" ? app.visit(uri(d.path)) : showDrive(app, d))}
          />
        </view>
        {(status(d) || d.conflicts.length > 0) && (
          <IconButton
            icon={d.conflicts.length ? "triangle-alert" : "info"}
            label={status(d) || d.name}
            onClick={() => showDrive(app, d)}
          />
        )}
      </view>
    ));
}
