import { batch, createMemo, createSignal, For, type Accessor } from "@lantharos/adler";
import { MenuPopup, Icon, colors, t } from "@luft/kontur";
import { defaults, type Column } from "../navigation/preferences.ts";
import type { Tabs } from "../navigation/tabs.tsx";
import { folderCount } from "../preview/thumbnails.ts";
import { kind, when, type Browser, type Entry } from "../model.ts";

const sort = (id: Column["id"]) => (id === "date" ? "modified" : id);
export function fields(
  tabs: Pick<Tabs, "fields" | "setFields">,
  width: Accessor<number>,
  hidden: Accessor<boolean>,
  location?: Accessor<string | undefined>,
) {
  function label(field: ReturnType<typeof sort> | "name") {
    const uri = location?.();
    if (uri === "trash:///" && field === "modified") return t("rover-list-deleted");
    if ((uri === "trash:///" || uri === "recent:///") && field === "kind") return t("rover-list-location");
    return t("rover-sort-" + field);
  }
  const visible = createMemo(() => {
    let room = width() - 164;
    const shown: Column[] = [];
    for (const column of tabs.fields()) {
      if (!column.visible) continue;
      room -= column.width + 10;
      if (room < 0) break;
      shown.push(column);
    }
    return shown;
  });
  function update(column: Column, patch: Partial<Column>) {
    tabs.setFields((all) => all.map((item) => (item.id === column.id ? { ...item, ...patch } : item)));
  }
  function move(column: Column, dx: number) {
    const list = tabs.fields().slice();
    const i = list.findIndex((c) => c.id === column.id);
    const j = i + Math.sign(dx);
    if (!list[j] || Math.abs(dx) < list[j]!.width / 2) return;
    list.splice(j, 0, ...list.splice(i, 1));
    tabs.setFields(list);
  }
  return { label, hidden, visible, update, move, all: tabs.fields, reset: () => tabs.setFields(defaults) };
}

type Fields = ReturnType<typeof fields>;
export function Head({
  app,
  fields,
  inset,
}: {
  app: Pick<Browser, "sort" | "descending" | "reverse" | "sortBy">;
  fields: Fields;
  inset?: boolean;
}) {
  const [menu, show] = createSignal(false);
  function header(item?: Accessor<Column>) {
    const field = item ? sort(item().id) : "name";
    const name = () => fields.label(field);
    const [delta, shift] = createSignal(0);
    let initial = 0;
    return (
      <view
        class="items-center gap-1.5 h-8 min-w-0"
        style={() => ({ width: item?.().width ?? 0, grow: item ? 0 : 1, justify: field === "size" ? "end" : "start" })}
      >
        <view
          class="grow min-w-0 items-center gap-1.5 h-8"
          style={() => ({
            x: delta(),
            justify: field === "size" ? "end" : "start",
            background: delta() ? colors.selected : undefined,
          })}
          accessibility={() => ({ role: "button", label: name() })}
          onDrag={
            item
              ? {
                  move: (dx) => shift(dx),
                  end: () => {
                    fields.move(item(), delta());
                    shift(0);
                  },
                  cancel: () => shift(0),
                }
              : undefined
          }
          onClick={() =>
            batch(() => {
              app.reverse(app.sort() === field ? !app.descending() : field === "modified" || field === "size");
              app.sortBy(field);
            })
          }
        >
          <view
            class="min-w-0 truncate text-caption font-semibold"
            style={() => ({ color: app.sort() === field ? colors.text : colors.muted })}
          >
            {name}
          </view>
          {() =>
            app.sort() === field && (
              <Icon name={app.descending() ? "go-down" : "go-up"} color={colors.muted} size={13} />
            )
          }
        </view>
        {item && (
          <view
            class="w-2 h-7 justify-center items-center"
            accessibility={() => ({ role: "button", label: t("rover-list-resize", { column: name() }) })}
            onDrag={{
              start: () => {
                initial = item().width;
              },
              move: (dx) => fields.update(item(), { width: Math.max(64, Math.min(320, Math.round(initial + dx))) }),
              cancel: () => fields.update(item(), { width: initial }),
            }}
          >
            <view class="w-px h-3 bg-line" />
          </view>
        )}
      </view>
    );
  }
  return (
    <view
      class="items-center h-8 px-2.5 mb-1.5 gap-2.5 shrink-0"
      style={{ margin: inset ? undefined : [0, 20, 6, 20] }}
      onMenu={() => show(true)}
    >
      <view class="absolute bottom-0 left-0 right-0 h-px bg-line" />
      {header()}
      <For each={fields.visible} by={(c) => c.id}>
        {(item) => header(item)}
      </For>
      {() =>
        menu() && (
          <MenuPopup side="bottom" align="end" onClose={() => show(false)} width={205}>
            {() =>
              fields.all().map((column) => (
                <view
                  class="h-8 items-center gap-2 hover:bg-hover px-2 rounded-small text-body"
                  onClick={() => fields.update(column, { visible: !column.visible })}
                >
                  {column.visible ? <Icon name="check" size={15} /> : <view class="w-[15px]" />}
                  {fields.label(sort(column.id))}
                </view>
              ))
            }
            <view
              class="h-8 items-center hover:bg-hover px-2 rounded-small text-body"
              onClick={() => {
                fields.reset();
                show(false);
              }}
            >
              {t("rover-list-reset-columns")}
            </view>
          </MenuPopup>
        )
      }
    </view>
  );
}

function value(id: Column["id"], entry: Entry, hidden: boolean) {
  if (id === "kind") return entry.location === "~" ? t("rover-place-home") : (entry.location ?? kind(entry));
  if (id === "size") {
    if (!entry.directory) return entry.size;
    const items = folderCount(entry)?.();
    return items && t("rover-list-items", { count: items[0] + (hidden ? items[1] : 0) });
  }
  const seconds = entry.trash ? entry.trash.deleted : entry.timestamp;
  return seconds ? when(seconds) : "";
}

export function Cells({ entry, fields }: { entry: Entry; fields: Fields }) {
  return (
    <For each={fields.visible} by={(c) => c.id}>
      {(column) => (
        <view
          class="text-caption text-muted shrink-0 pr-3"
          style={() => ({ width: column().width, justify: column().id === "size" ? "end" : "start" })}
        >
          <view class="min-w-0 truncate">{() => value(column().id, entry, fields.hidden())}</view>
        </view>
      )}
    </For>
  );
}
