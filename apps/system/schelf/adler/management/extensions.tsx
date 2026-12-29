import { createEffect, createMemo, createSignal, feed, open, post, untrack } from "@lantharos/adler";
import { colors, Icon, Spinner, Switch, t } from "@luft/porcelain";
import { Artwork, type ListingProps } from "../browse/tiles.tsx";
import { inventory, preview, type Response } from "../store/data.ts";

interface Extension {
  id: string;
  name: string;
  state: string;
  enabled: boolean;
  problem?: string;
}
const extensionList = feed<Response<Extension[]>>("schelf.extensions");
export const extensionStatus = createMemo(() => {
  const result = extensionList();
  return result && (result.error ?? "");
});
const changed = feed<{ id: string; error?: string }>("schelf.extension-result");

let roster: Pick<Extension, "id" | "name">[] = [];
export const extensionNames = createMemo(() => {
  const data = extensionList()?.data ?? [];
  if (data.length !== roster.length || data.some(({ id, name }, i) => id !== roster[i]?.id || name !== roster[i]?.name))
    roster = data.map(({ id, name }) => ({ id, name }));
  return roster;
});

const configure = (id: string) => open("luft-settings:extensions/" + encodeURIComponent(id));

function ExtensionSwitch({ id, label }: { id: string; label: string }) {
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
    const extension = extensionList()?.data?.find((item) => item.id === id);
    if (!extension) return null;
    const problem = error() || extension.problem;
    return (
      <>
        {problem && <view class="text-muted text-sm min-w-0">{problem}</view>}
        {() =>
          pending() ? (
            <Spinner />
          ) : preview() || extension.state === "invalid" ? (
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
      </>
    );
  };
}

export function ExtensionControl({ id }: { id: string }) {
  const label = t("store-extension-on");
  const settings = t("store-extension-settings");
  const present = createMemo(() => extensionList()?.data?.some((item) => item.id === id));
  return (
    <view class="flex-col bg-raised rounded-[16px] p-1">
      {() => {
        const error = extensionStatus();
        if (error) return <view class="text-sm text-muted px-3 py-2">{error}</view>;
        if (!present()) return null;
        return (
          <view class="items-center gap-4 min-h-[48px] px-3">
            <view class="grow">{label}</view>
            <ExtensionSwitch id={id} label={label} />
          </view>
        );
      }}
      <view
        class="items-center h-12 px-3 rounded-xl hover:bg-hover active:bg-selected"
        accessibility={{ role: "button", label: settings }}
        onClick={() => configure(id)}
      >
        <view class="grow">{settings}</view>
        <Icon name="chevron-right" size={15} color={colors.muted} />
      </view>
    </view>
  );
}

export function InstalledExtensions({ items, show }: ListingProps) {
  const records = new Map(inventory()?.map((record) => [record.key, record]));
  return (
    <view class="flex-col gap-2">
      {items.map((item) => {
        const record = item.record ? records.get(item.record) : undefined;
        const id = record?.id ?? item.id;
        return (
          <view class="items-center gap-3 bg-raised rounded-[16px] pr-4">
            <view
              class="grow w-0 items-center gap-3 px-3 h-[68px] rounded-[16px] hover:bg-hover active:bg-selected"
              accessibility={{ role: "button", label: item.name }}
              onClick={() => (record ? show(item) : configure(id))}
            >
              {item.icon ? <Artwork item={item} size={40} /> : <Icon name="puzzle" size={28} color={colors.muted} />}
              <view class="grow w-0 text-[15px] font-medium truncate">{item.name}</view>
              <Icon name="chevron-right" size={15} color={colors.muted} />
            </view>
            {record?.block?.action !== "block" && <ExtensionSwitch id={id} label={item.name} />}
          </view>
        );
      })}
    </view>
  );
}
