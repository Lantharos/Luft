import { createSignal, feed, post } from "@lantharos/adler";
import { Button, Dialog, IconButton, Scroll, Spinner, t } from "@luft/porcelain";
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
  title: string;
  error?: string;
  state: "queued" | "running" | "failed";
  progress?: { fraction?: number };
}
const opened = feed<Response<Failure> & { name: string }>("schelf.opened");
const activity = feed<Operation[]>("schelf.activity");
const [visible, display] = createSignal(false);
const [closed, dismiss] = createSignal<ReturnType<typeof opened>>(undefined);
export function ActivityButton() {
  if (!activity()?.length) return null;
  return <IconButton icon="download" label={t("store-activity")} onClick={() => display(true)} />;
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
                  {item.state === "running" &&
                    (item.progress?.fraction != null ? (
                      <view class="text-muted text-sm">{Math.round(item.progress.fraction * 100)}%</view>
                    ) : (
                      <Spinner />
                    ))}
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
