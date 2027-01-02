import { createSignal, createTask } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@lantharos/kontur";
import type { Answer, Approval, Role } from "../commands.ts";
import { answered, askAgain } from "./answers.ts";
import { follow, forgetApprovals } from "./approval.tsx";

const ROLES = ["developer", "admin"] as const satisfies Role[];

interface Change {
  title: string;
  detail?: string;
  label: string;
  field?: string;
  placeholder?: string;
  valid?: (value: string) => boolean;
  /** Whether to ask for the role of a member too. */
  memberRole?: boolean;
  /** What the approval in the browser is called, when that isn’t the title. */
  asks?: (value: string) => string;
  /** Does it, or asks for an approval. */
  submit: (value: string, role: Role) => Promise<Answer<Approval | null>>;
}
const [desired, choose] = createSignal<Change | null>(null);
/** Asks before changing something in the store. */
export const change = (action: Change) => choose(action);

export function forgetChanges() {
  choose(null);
  forgetApprovals();
}

export function ChangeDialog() {
  const task = desired();
  if (!task) return null;
  const { title, detail, label, field, placeholder, valid, memberRole, asks, submit } = task;
  const [input, setInput] = createSignal("");
  const [role, setRole] = createSignal<Role>("developer");
  const value = () => input().trim();
  const submitting = createTask(async () => {
    const approval = await answered(submit(value(), role()));
    choose(null);
    if (approval) follow(asks?.(value()) ?? title, approval);
    else askAgain();
  });
  const { busy, error } = submitting;
  const close = () => {
    if (!busy()) choose(null);
  };
  const invalid = () => !!field && (!value() || (!!valid && !valid(value())));
  const go = () => {
    if (!busy() && !invalid()) void submitting.run();
  };
  return (
    <Dialog
      title={title}
      size="medium"
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} disabled={busy} />
          <Button primary label={label} busy={busy} disabled={invalid} onClick={go} />
        </>
      }
    >
      <view class="flex-col gap-3">
        {detail && <view>{detail}</view>}
        {field && (
          <TextField
            label={field}
            placeholder={placeholder}
            autoFocus
            value={input}
            onChange={setInput}
            onSubmit={go}
            onCancel={close}
          />
        )}
        {memberRole && (
          <view class="items-center gap-2">
            <view class="grow">{t("developer-members-role")}</view>
            {() =>
              ROLES.map((value) => (
                <Button
                  primary={value === role()}
                  disabled={busy}
                  label={t(`developer-role-${value}`)}
                  onClick={() => setRole(value)}
                />
              ))
            }
          </view>
        )}
        {() => error() && <view class="text-body text-danger">{error()!.message}</view>}
      </view>
    </Dialog>
  );
}
