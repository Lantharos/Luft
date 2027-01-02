import { createSignal, createEffect, open, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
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
import type { Browser } from "../model.ts";
import type { Tabs } from "../navigation/tabs.tsx";
import { cloudAction, path, task, uri } from "./state.tsx";

type Usage = { used: number; total: number };
export const quotas = feed<Record<string, Usage>>("rover.quotas");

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

interface Drive {
  account: string;
  name: string;
  path: string;
  provider: string;
  state: "ready" | "offline" | "problem" | "signInAgain" | "connecting";
  paused: "metered" | "battery" | null;
  problem: string | null;
  syncing: number;
  usage: Usage | null;
  conflicts: { path: string; copy: string }[];
  kept: string[];
  web: boolean;
  shareLinks: boolean;
}
interface Session {
  session: string;
  step:
    | { step: "browser"; url: string }
    | { step: "done"; account: string }
    | { step: "failed"; message: string }
    | { step: "working" };
}
export const drives = feed<Drive[] | null>("rover.drives");
const changed = feed<string[]>("rover.cloudChanged");
const progress = feed<Session>("rover.cloudStep");
const [pending, waitFor] = createSignal("");
export const holding = (file: string) => drives()?.find((d) => d.path === file || file.startsWith(d.path + "/"));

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
  const job = task("cloud");
  const [session, setSession] = createSignal("");
  const [browser, browse] = createSignal("");
  const cancel = () => {
    if (session()) post("rover.cloud", [0, { action: "cancel", session: session() }]);
    close();
  };
  const follow = ({ step }: Session) => {
    if (step.step === "browser" && browser() !== step.url) {
      browse(step.url);
      open(step.url);
    }
    if (step.step === "done") {
      waitFor(step.account);
      close();
    }
    if (step.step === "failed") {
      job.fail(step.message);
      setSession("");
      browse("");
    }
  };
  createEffect(() => {
    const update = progress();
    if (update && session() === update.session) untrack(() => follow(update));
  });
  const start = () =>
    job.run<Session>({ action: "google" }, (initial) => {
      follow(initial);
      setSession(initial.session);
    });
  start();
  return (
    <Dialog
      title={t("rover-google-working-title")}
      onClose={() => !job.busy() && cancel()}
      actions={
        <>
          <Button disabled={job.busy} label={t("ui-dialog-cancel")} onClick={cancel} />
          {() =>
            job.error() ? (
              <Button primary label={t("rover-cloud-try-again")} onClick={start} />
            ) : (
              browser() && <Button primary label={t("rover-google-browser-again")} onClick={() => open(browser())} />
            )
          }
        </>
      }
    >
      {() =>
        job.error() ? (
          <view class="text-body text-danger">{job.error()}</view>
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

function status(d: Drive) {
  if (d.state === "offline") return t(d.kept.length ? "rover-cloud-offline-kept" : "rover-cloud-offline");
  if (d.state === "connecting") return t("rover-cloud-connecting");
  if (d.state === "signInAgain") return t("rover-cloud-sign-in-again");
  if (d.state === "problem") return d.problem ?? t("rover-cloud-not-connected");
  if (d.paused) return t("rover-cloud-paused-" + d.paused);
  if (d.syncing) return t("rover-cloud-syncing-changes", { count: d.syncing });
  return "";
}

const showDrive = (app: Browser, drive: Drive) =>
  openDialog((close) => {
    const current = () => drives()?.find(({ account }) => account === drive.account) ?? drive;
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
                      onClick={() => cloudAction(app, { action: "dismiss", account: drive.account, copy })}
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
  const refresh = () => {
    const folder = current();
    const drive = holding(folder);
    if (drive) post("rover.cloudList", [folder, drive.provider === "google"]);
  };
  createEffect(() => {
    app.entries();
    refresh();
  });
  createEffect(() => {
    const paths = changed();
    untrack(() => {
      if (paths?.includes(current())) app.reload();
    });
  });
  createEffect(() => {
    const connected = drives()?.find((d) => pending() === d.account && d.state === "ready");
    if (connected) {
      waitFor("");
      untrack(() => app.visit(uri(connected.path)));
    }
  });
  return () =>
    drives()?.map((d) => (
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
