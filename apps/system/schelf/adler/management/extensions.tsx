import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { Spinner, Switch, t } from "@luft/porcelain";
import { preview, type Response } from "../store/data.ts";
interface Extension {
  id: string;
  enabled: boolean;
  problem?: string;
}
const list = feed<Response<Extension[]>>("schelf.extensions");
const changed = feed<{ id: string; error?: string }>("schelf.extension-result");
export function ExtensionControl({ id }: { id: string }) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal("");
  const initial = untrack(changed);
  createEffect(() => {
    const result = changed();
    if (result?.id === id && result !== initial) {
      setPending(false);
      setError(result.error ?? "");
    }
  });
  return () => {
    const result = list();
    if (result?.error) return <view class="text-sm text-muted">{result.error}</view>;
    const extension = result?.data?.find((item) => item.id === id);
    if (!extension) return null;
    const label = t("store-extension-on");
    return (
      <view class="flex-col px-3 gap-2">
        <view class="items-center gap-4 h-11">
          <view class="grow">{label}</view>
          {() =>
            pending() ? (
              <Spinner />
            ) : preview() ? (
              <view class="text-muted">{t(extension.enabled ? "store-on" : "store-off")}</view>
            ) : (
              <Switch
                label={label}
                checked={extension.enabled}
                onChange={(on) => {
                  setPending(true);
                  post("schelf.extensions", { id, on });
                }}
              />
            )
          }
        </view>
        {() => (error() || extension.problem) && <view class="text-muted text-sm">{error() || extension.problem}</view>}
      </view>
    );
  };
}
