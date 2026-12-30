import { createMemo, createSignal } from "@lantharos/adler";
import { colors, Icon, Spinner, Switch, t } from "@luft/kontur";
import { Artwork, type ListingProps } from "../browse/tiles.tsx";
import { inventory, preview } from "../store/data.ts";
import { extensionList, extensionStatus, run } from "../extensions/state.tsx";
import type { Extension } from "../../../settings/adler/shared/types";

let roster: Pick<Extension, "id" | "name">[] = [];
export const extensionNames = createMemo(() => {
  const data = extensionList()?.data ?? [];
  if (data.length !== roster.length || data.some(({ id, name }, i) => id !== roster[i]?.id || name !== roster[i]?.name))
    roster = data.map(({ id, name }) => ({ id, name }));
  return roster;
});

function ExtensionSwitch({ id, label }: { id: string; label: string }) {
  const [pending, setPending] = createSignal(false);
  return () => {
    const extension = extensionList()?.data?.find((item) => item.id === id);
    if (!extension) return null;
    const problem = extension.problem;
    return (
      <>
        {problem && <view class="text-muted text-body min-w-0">{problem}</view>}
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
                run(on ? "enable" : "disable", { id }, undefined, () => setPending(false));
              }}
            />
          )
        }
      </>
    );
  };
}

export function ExtensionControl({ id, configure }: { id: string; configure: (id: string) => void }) {
  const label = t("store-extension-on");
  const settings = t("store-extension-settings");
  const present = createMemo(() => extensionList()?.data?.some((item) => item.id === id));
  return (
    <view class="flex-col bg-raised rounded-group p-1">
      {() => {
        const error = extensionStatus();
        if (error) return <view class="text-body text-muted px-3 py-2">{error}</view>;
        if (!present()) return null;
        return (
          <view class="items-center gap-4 min-h-[48px] px-3">
            <view class="grow">{label}</view>
            <ExtensionSwitch id={id} label={label} />
          </view>
        );
      }}
      <view
        class="items-center h-12 px-3 rounded-row hover:bg-hover active:bg-selected"
        accessibility={{ role: "button", label: settings }}
        onClick={() => configure(id)}
      >
        <view class="grow">{settings}</view>
        <Icon name="chevron-right" size={15} color={colors.muted} />
      </view>
    </view>
  );
}

export function InstalledExtensions({ items, show, configure }: ListingProps & { configure: (id: string) => void }) {
  const records = new Map(inventory()?.map((record) => [record.key, record]));
  return (
    <view class="flex-col gap-2">
      {items.map((item) => {
        const record = item.record ? records.get(item.record) : undefined;
        const id = record?.id ?? item.id;
        return (
          <view class="items-center gap-3 bg-raised rounded-group p-1 pr-4">
            <view
              class="grow w-0 items-center gap-3 px-3 h-[60px] rounded-row hover:bg-hover active:bg-selected"
              accessibility={{ role: "button", label: item.name }}
              onClick={() => (record ? show(item) : configure(id))}
            >
              {item.icon ? <Artwork item={item} size={40} /> : <Icon name="puzzle" size={28} color={colors.muted} />}
              <view class="grow w-0 text-label font-medium truncate">{item.name}</view>
              <Icon name="chevron-right" size={15} color={colors.muted} />
            </view>
            {record?.block?.action !== "block" && <ExtensionSwitch id={id} label={item.name} />}
          </view>
        );
      })}
    </view>
  );
}
