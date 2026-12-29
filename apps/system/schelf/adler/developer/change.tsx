import { after, createEffect, createSignal, feed, onCleanup, open, post, untrack } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@luft/porcelain";
import type { Approval } from "../../src/lib/developer/store.ts";

export type Query = {
  view: string;
  id?: string;
  item?: string;
  channel?: string;
  days?: string;
  action?: object;
  change?: object;
};
type Answer = { request: number; data?: unknown; error?: string; state?: "offline" | "signed-out" };
const reply = feed<Answer>("schelf.dashboard");
let serial = 0;
export function send(query: Query) {
  post("schelf.dashboard", { ...query, request: ++serial });
  return serial;
}
export function listen(request: () => number, done: (data: unknown, error: string, state?: Answer["state"]) => void) {
  createEffect(() => {
    const result = reply();
    if (result?.request !== request()) return;
    if (result.state === "signed-out") {
      choose(null);
      post("schelf.account", null);
    }
    untrack(() =>
      done(result.data, result.state ? t("developer-problem-" + result.state) : (result.error ?? ""), result.state),
    );
  });
}

interface Change {
  title: string;
  detail?: string;
  label: string;
  field?: string;
  valid?: (value: string) => boolean;
  memberRole?: boolean;
  submit: (value: string, role: "developer" | "admin") => Query;
}
const [desired, choose] = createSignal<Change | null>(null);
export const change = (action: Change) => choose(action);
export const [revision, reload] = createSignal(0);

export function ChangeDialog() {
  const task = desired();
  if (!task) return null;
  const [input, setInput] = createSignal("");
  const [role, setRole] = createSignal<"developer" | "admin">("developer");
  const [pending, setPending] = createSignal(false);
  const [error, fail] = createSignal("");
  const [approval, review] = createSignal<Approval | null>(null);
  let request = 0;
  let cancelTimer: (() => void) | undefined;
  const run = (query: Query) => {
    cancelTimer?.();
    fail("");
    setPending(query.view !== "approval");
    request = send(query);
  };
  const close = () => {
    if (pending()) return;
    const active = approval();
    if (active?.status === "pending") run({ view: "cancel", id: active.id });
    else choose(null);
  };
  const invalid = () => !!task.field && (!input().trim() || (!!task.valid && !task.valid(input().trim())));
  const submit = () => {
    if (pending() || approval() || invalid()) return;
    run(task.submit(input().trim(), role()));
  };
  listen(
    () => request,
    (data, error) => {
      setPending(false);
      if (error) {
        fail(error);
        return;
      }
      const result = data as Approval | null;
      if (result?.steps && result.status === "pending") {
        if (!approval() && result.url.startsWith("https://")) open(result.url);
        review(result);
        cancelTimer = after(2000, () => run({ view: "approval", id: result.id }));
        return;
      }
      if (result?.steps && result.status !== "done" && result.status !== "cancelled") {
        review(result);
        fail(t("developer-approval-" + result.status));
        return;
      }
      choose(null);
      reload((value) => value + 1);
    },
  );
  onCleanup(() => cancelTimer?.());
  return () => {
    const current = approval();
    return (
      <Dialog
        title={task.title}
        onClose={close}
        actions={
          <>
            <Button
              label={t(current && current.status !== "pending" ? "ui-dialog-done" : "ui-dialog-cancel")}
              onClick={close}
              disabled={pending}
            />
            {current ? (
              current.status === "pending" &&
              current.url.startsWith("https://") && (
                <Button label={t("developer-approval-open-again")} onClick={() => open(current.url)} />
              )
            ) : (
              <Button primary label={task.label} busy={pending} disabled={invalid} onClick={submit} />
            )}
          </>
        }
      >
        <view class="flex-col gap-3">
          {current ? (
            <>
              {current.status === "pending" && (
                <view>{t(current.passkey ? "developer-approval-passkey" : "developer-approval-browser")}</view>
              )}
              {current.steps.map((step) => (
                <view class="text-sm text-muted">{step.detail || step.summary}</view>
              ))}
            </>
          ) : (
            <>
              {task.detail && <view>{task.detail}</view>}
              {task.field && (
                <TextField label={task.field} autoFocus value={input} onChange={setInput} onSubmit={submit} onCancel={close} />
              )}
              {task.memberRole && (
                <view class="items-center gap-2">
                  <view class="grow">{t("developer-members-role")}</view>
                  {() =>
                    (["developer", "admin"] as const).map((value) => (
                      <Button
                        primary={value === role()}
                        disabled={pending}
                        label={t("developer-role-" + value)}
                        onClick={() => setRole(value)}
                      />
                    ))
                  }
                </view>
              )}
            </>
          )}
          {() => error() && <view class="text-sm text-muted">{error()}</view>}
        </view>
      </Dialog>
    );
  };
}
