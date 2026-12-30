import { createSignal, createEffect, feed, post, untrack, type Child } from "@lantharos/adler";
import { Button, Dialog, Scroll, TextField, t, Spinner } from "@luft/kontur";
import { dialog, setDialog } from "../sections/shared";

type Reply = { id: number; result: { Ok: unknown } | { Err: string } };
const pending = new Map<number, (reply: Reply["result"]) => void>();
let serial = 0;
export const close = () => setDialog(null);

export function useDevices(page: () => string) {
  const response = feed<Reply>("settings.device.result");
  createEffect(() => {
    page();
    pending.clear();
  });
  createEffect(() => {
    const reply = response();
    if (!reply) return;
    const deliver = pending.get(reply.id);
    pending.delete(reply.id);
    if (deliver) untrack(() => deliver(reply.result));
  });
}
export function run<T = unknown>(
  op: string,
  data?: unknown,
  success?: (value: T) => void,
  finish?: () => void,
  failure?: (error: string) => void,
) {
  const id = ++serial;
  pending.set(id, (result) => {
    finish?.();
    if ("Err" in result) return failure ? failure(result.Err) : message(t("settings-change-failed"), result.Err);
    success?.(result.Ok as T);
  });
  if (op === "shortcut") post("settings.shortcut", { id, command: data });
  else post("settings.device", { id, command: { op, data } });
}
export function message(title: string, text: string) {
  setDialog(() => () => (
    <Dialog title={title} onClose={close}>
      <view class="text-muted text-body">{text}</view>
    </Dialog>
  ));
}
export function confirm(title: string, text: string, label: string, op: string, data: unknown) {
  setDialog(() => () => (
    <Dialog title={title} onClose={close} actions={<Action primary destructive label={label} op={op} data={() => data} done={close} />}>
      <view class="text-body text-muted">{text}</view>
    </Dialog>
  ));
}
export function Action<T>(props: {
  label: string;
  op: string;
  data?: () => unknown;
  done?: (value: T) => void;
  disabled?: () => boolean;
  primary?: boolean;
  destructive?: boolean;
}) {
  const [busy, set] = createSignal(false);
  const submit = () => {
    const owner = dialog();
    set(true);
    run<T>(
      props.op,
      props.data?.(),
      (value) => {
        if (dialog() === owner) props.done?.(value);
      },
      () => set(false),
    );
  };
  return (
    <Button
      label={props.label}
      primary={props.primary}
      destructive={props.destructive}
      busy={busy}
      disabled={props.disabled}
      onClick={submit}
    />
  );
}
export function field(label: string, value = "", secret = false) {
  const [get, set] = createSignal(value);
  return {
    get,
    set,
    render: () => (
      <view class="flex-col gap-1 shrink-0">
        <view class="text-body text-muted">{t(label)}</view>
        <view class="shrink-0">
          <TextField label={t(label)} value={get} onChange={set} secret={secret} placeholder="" />
        </view>
      </view>
    ),
  };
}
export const loading = () => (
  <view class="h-20 items-center justify-center">
    <Spinner />
  </view>
);
export const scroll = (children: Child, height = 330) => (
  <view class="min-h-0" style={{ height }}>
    <Scroll>
      <view class="flex-col gap-3 pr-2">{children}</view>
    </Scroll>
  </view>
);
