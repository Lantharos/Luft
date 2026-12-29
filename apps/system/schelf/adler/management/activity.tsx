import { createMemo, createSignal, feed, post, type Child } from "@lantharos/adler";
import { colors, Button, Dialog, Icon, IconButton, Scroll, Spinner, t } from "@luft/porcelain";
import type { Item } from "../catalog.ts";
import type { Response } from "../store/data.ts";

interface Failure {
  crashed: boolean;
  missing?: { kind: string; name: string };
  package?: string;
  output: string[];
}
interface Operation {
  id: number;
  key: string;
  members: string[];
  title: string;
  error?: string;
  state: "queued" | "running" | "failed";
  progress?: { fraction?: number };
}
const opened = feed<Response<Failure> & { name: string }>("schelf.opened");
const activity = feed<Operation[]>("schelf.activity");
const [visible, display] = createSignal(false);
const [closed, dismiss] = createSignal<ReturnType<typeof opened>>(undefined);
const operations = createMemo(() => {
  const index = new Map<string, Operation>();
  for (const op of activity() ?? []) {
    for (const key of [op.key, ...op.members]) {
      if (index.get(key)?.state !== "running") index.set(key, op);
    }
  }
  return index;
});
const hasActivity = createMemo(() => operations().size > 0);
const progress = createMemo(() => {
  let count = 0,
    total = 0;
  for (const op of activity() ?? []) {
    if (op.state !== "running") continue;
    if (op.progress?.fraction == null) return null;
    count++;
    total += op.progress.fraction;
  }
  return count ? total / count : undefined;
});

export function activityFor(keys: string[]) {
  return createMemo(() => {
    const index = operations();
    for (const key of keys) {
      const op = index.get(key);
      if (op) return op;
    }
  });
}

function Progress({ op }: { op: Operation }) {
  if (op.state !== "running") return <Icon name={op.state === "queued" ? "hourglass" : "dialog-warning"} size={18} />;
  const fraction = op.progress?.fraction;
  if (fraction == null) return <Spinner />;
  return (
    <view class="flex-col items-end gap-1.5">
      <view class="text-sm tabular-nums">{Math.round(fraction * 100)}%</view>
      <view class="w-12 h-1 rounded-full bg-selected">
        <view class="h-1 rounded-full" style={{ background: colors.accent, width: `${fraction * 100}%` }} />
      </view>
    </view>
  );
}

export function ActivityFor({ keys, idle }: { keys: string[]; idle: () => Child }) {
  const current = activityFor(keys);
  return () => {
    const op = current();
    if (!op) return idle();
    return (
      <view
        class="items-center h-9 px-2 rounded-xl hover:bg-hover active:bg-selected"
        accessibility={{ role: "button", label: t("store-activity") }}
        onClick={() => display(true)}
      >
        <Progress op={op} />
      </view>
    );
  };
}

export function ActivityButton() {
  if (!hasActivity()) return null;
  return <IconButton icon="download" progress={progress} label={t("store-activity")} onClick={() => display(true)} />;
}
export function ActivityDialog() {
  if (!visible()) return null;
  const items = activity() ?? [];
  return (
    <Dialog title={t("store-activity")} onClose={() => display(false)}>
      {!items.length ? (
        <view>{t("ui-dialog-done")}</view>
      ) : (
        <view style={{ height: Math.min(300, items.length * 80) }}>
          <Scroll>
            <view class="flex-col gap-3">
              {items.map((item) => (
                <view class="gap-3 items-center py-2">
                  <view class="flex-col grow min-w-0 gap-1">
                    <view class="font-medium truncate">{item.title}</view>
                    {item.error && <view class="text-sm text-muted">{item.error}</view>}
                  </view>
                  <Progress op={item} />
                  <Button
                    label={t(item.state === "failed" ? "ui-toast-dismiss" : "ui-dialog-cancel")}
                    onClick={() => post("schelf.stop", item.id)}
                  />
                </view>
              ))}
            </view>
          </Scroll>
        </view>
      )}
    </Dialog>
  );
}
export function FailureDialog({ show }: { show: (item: Item) => void }) {
  const reply = opened();
  if (!reply || reply === closed() || (!reply.error && !reply.data)) return null;
  const close = () => dismiss(reply);
  const reason = reply.data;
  const name = reason?.package;
  const needed = reason?.missing && t("open-failed-need", { ...reason.missing });
  const message =
    reply.error ??
    (needed
      ? name
        ? t("open-failed-missing-package", { needed, package: name })
        : t("open-failed-missing", { needed })
      : t(reason?.crashed ? "open-failed-crashed" : "open-failed-closed"));
  return (
    <Dialog
      title={t("open-failed-title", { name: reply.name })}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-close")} onClick={close} />
          {name && (
            <Button
              primary
              label={t("open-failed-add", { name })}
              onClick={() => {
                close();
                show({
                  id: "package/" + name,
                  name,
                  package: name,
                  origin: "fedora",
                  kind: "app",
                  description: "",
                  summary: "",
                  icon: "",
                  keywords: [],
                  categories: [],
                });
              }}
            />
          )}
        </>
      }
    >
      <view class="flex-col gap-3">
        <view>{message}</view>
        {!!reason?.output.length && (
          <view class="h-[148px]">
            <Scroll>
              <view class="text-sm text-muted">{reason.output.join("\n")}</view>
            </Scroll>
          </view>
        )}
      </view>
    </Dialog>
  );
}
