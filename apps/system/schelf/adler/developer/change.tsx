import { createSignal } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@lantharos/kontur";
import { follow, forgetApprovals } from "./approval.tsx";
import { listen, reload, send, type Query } from "./resources.ts";
import type { Approval } from "./types.ts";

interface Change {
  title: string;
  detail?: string;
  label: string;
  field?: string;
  placeholder?: string;
  valid?: (value: string) => boolean;
  memberRole?: boolean;
  /** What the approval in the browser is called, when that isn’t the title. */
  asks?: (value: string) => string;
  submit: (value: string, role: "developer" | "admin") => Query;
}
const [desired, choose] = createSignal<Change | null>(null);
export const change = (action: Change) => choose(action);

export function forgetChanges() {
  choose(null);
  forgetApprovals();
}

export function ChangeDialog() {
  const task = desired();
  if (!task) return null;
  const [input, setInput] = createSignal("");
  const [role, setRole] = createSignal<"developer" | "admin">("developer");
  const [pending, setPending] = createSignal(false);
  const [error, fail] = createSignal("");
  let request = 0;
  const close = () => {
    if (!pending()) choose(null);
  };
  const invalid = () => !!task.field && (!input().trim() || (!!task.valid && !task.valid(input().trim())));
  const submit = () => {
    if (pending() || invalid()) return;
    fail("");
    setPending(true);
    request = send(task.submit(input().trim(), role()));
  };
  listen(
    () => request,
    (data, error) => {
      setPending(false);
      if (error) {
        fail(error);
        return;
      }
      choose(null);
      const result = data as Approval | null;
      if (result?.steps) follow(task.asks?.(input().trim()) ?? task.title, result);
      else reload((value) => value + 1);
    },
  );
  return (
    <Dialog
      title={task.title}
      size="medium"
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} disabled={pending} />
          <Button primary label={task.label} busy={pending} disabled={invalid} onClick={submit} />
        </>
      }
    >
      <view class="flex-col gap-3">
        {task.detail && <view>{task.detail}</view>}
        {task.field && (
          <TextField
            label={task.field}
            placeholder={task.placeholder}
            autoFocus
            value={input}
            onChange={setInput}
            onSubmit={submit}
            onCancel={close}
          />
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
        {() => error() && <view class="text-body text-danger">{error()}</view>}
      </view>
    </Dialog>
  );
}
