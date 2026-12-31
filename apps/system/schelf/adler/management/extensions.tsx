import { createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { IconButton, showMessage, Spinner, Switch, t, ToggleTile } from "@luft/kontur";
import { Columns } from "../browse/columns.tsx";
import { Artwork, type ListingProps } from "../browse/tiles.tsx";
import { inventory, preview } from "../store/data.ts";
import { extensionList, run, watchExtensions } from "../extensions/state.tsx";
import type { Extension } from "../../../settings/adler/shared/types";

let roster: Pick<Extension, "id" | "name">[] = [];
export const extensionNames = createMemo(() => {
  const data = extensionList()?.data ?? [];
  if (data.length !== roster.length || data.some(({ id, name }, i) => id !== roster[i]?.id || name !== roster[i]?.name))
    roster = data.map(({ id, name }) => ({ id, name }));
  return roster;
});

function createExtension(id: string) {
  const [pending, wait] = createSignal(false);
  const extension = createMemo(() => extensionList()?.data?.find((item) => item.id === id));
  return {
    pending,
    known: createMemo(() => !!extension()),
    enabled: createMemo(() => !!extension()?.enabled),
    problem: createMemo(() => extension()?.problem),
    fixed: createMemo(() => !!preview() || extension()?.state === "invalid"),
    turn(on: boolean) {
      wait(true);
      run(on ? "enable" : "disable", { id }, undefined, () => wait(false));
    },
  };
}

function Problem({ label, text }: { label: string; text: Accessor<string | null | undefined> }) {
  return () => {
    const problem = text();
    return problem && <IconButton icon="triangle-alert" label={problem} onClick={() => showMessage(label, problem)} />;
  };
}

function ExtensionSwitch({ id, label }: { id: string; label: string }) {
  const { pending, known, enabled, problem, fixed, turn } = createExtension(id);
  return () =>
    known() && (
      <view class="shrink-0 items-center gap-2">
        <Problem label={label} text={problem} />
        {() =>
          pending() ? (
            <Spinner />
          ) : fixed() ? (
            <view class="text-body text-muted">{() => t(enabled() ? "store-on" : "store-off")}</view>
          ) : (
            <Switch label={label} checked={enabled} onChange={turn} />
          )
        }
      </view>
    );
}

/** Whether an extension is in use, on its page. */
export function ExtensionTile({ id }: { id: string }) {
  watchExtensions();
  const label = t("store-extension-on");
  const { pending, enabled, problem, fixed, turn } = createExtension(id);
  return (
    <ToggleTile
      icon="puzzle"
      label={label}
      checked={enabled}
      onChange={turn}
      disabled={() => pending() || fixed()}
      action={<Problem label={label} text={problem} />}
    />
  );
}

export function InstalledExtensions({ items, show, configure }: ListingProps & { configure: (id: string) => void }) {
  const records = createMemo(() => new Map(inventory()?.map((record) => [record.key, record])));
  return (
    <Columns items={items} by={(item) => item.id} most={2} narrowest={330} gap={8}>
      {(entry) => {
        const item = entry();
        const record = createMemo(() => (item.record ? records().get(item.record) : undefined));
        const id = record()?.id ?? item.id;
        return (
          <view
            class="grow items-center gap-3 pl-3 pr-4 py-2.5 rounded-group bg-raised hover:bg-hover active:bg-selected"
            accessibility={{ role: "button", label: item.name }}
            onClick={() => (record() ? show(item) : configure(id))}
          >
            <Artwork item={item} size={42} />
            <view class="grow min-w-0 text-label font-medium truncate">{item.name}</view>
            {() => record()?.block?.action !== "block" && <ExtensionSwitch id={id} label={item.name} />}
          </view>
        );
      }}
    </Columns>
  );
}
