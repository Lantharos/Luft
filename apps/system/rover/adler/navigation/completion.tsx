import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  feed,
  onKey,
  post,
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { colors, dialogOpen, focused, Icon, language, t, TextField } from "@luft/porcelain";
import type { Browser } from "../model.ts";

const compare = new Intl.Collator(language, { sensitivity: "base", numeric: true }).compare;
const replies = feed<[number, string[]]>("rover.completions");
let serial = 0;
const rows = 7;

function prefix(names: string[]) {
  let common = names[0]!;
  for (const name of names) {
    let i = 0;
    while (i < common.length && name[i]?.toLowerCase() === common[i]!.toLowerCase()) i++;
    common = common.slice(0, i);
  }
  return common;
}

interface LocationProps {
  app: Pick<Browser, "location" | "hidden">;
  id: symbol;
  value: Accessor<string>;
  change: (text: string) => void;
  submit: () => void;
  cancel: () => void;
  selectAll: boolean;
}

export function LocationInput({ app, id, value, change, submit, cancel, selectAll }: LocationProps) {
  const [choices, setChoices] = createSignal<string[]>([]);
  const [selected, select] = createSignal(-1);
  const [first, scroll] = createSignal(0);
  const showing = createMemo(() => choices().length > 0);
  let base = "";
  let request: { id: number; draft: string; backwards: boolean } | undefined;
  let cached: { base: string; folders: string[] } | undefined;

  function clear() {
    request = undefined;
    if (showing()) setChoices([]);
    select(-1);
    scroll(0);
  }
  function replace(text: string) {
    clear();
    change(text);
  }
  function cycle(backwards: boolean) {
    const count = choices().length;
    const index = backwards ? (selected() <= 0 ? count - 1 : selected() - 1) : (selected() + 1) % count;
    select(index);
    scroll((first) => Math.max(index - rows + 1, Math.min(index, first)));
    change(base + choices()[index] + "/");
  }
  function offer(folders: string[], backwards: boolean) {
    const part = value().slice(base.length).toLowerCase();
    const hidden = app.hidden() || part.startsWith(".");
    const matches = folders
      .filter((folder) => (hidden || !folder.startsWith(".")) && folder.toLowerCase().startsWith(part))
      .sort(compare);
    if (!matches.length) return;
    if (matches.length === 1) return replace(base + matches[0] + "/");
    setChoices(matches);
    const common = prefix(matches);
    if (common.length > part.length) change(base + common);
    else cycle(backwards);
  }
  function complete(backwards: boolean) {
    if (showing()) return cycle(backwards);
    const draft = value();
    if (request?.draft === draft || draft.includes("://")) return;
    base = draft.slice(0, draft.lastIndexOf("/") + 1);
    if (cached?.base === base) return offer(cached.folders, backwards);
    request = { id: ++serial, draft, backwards };
    post("rover.complete", [request.id, app.location(), base || "."]);
  }
  createEffect(() => {
    const reply = replies();
    const pending = request;
    if (!reply || !pending || reply[0] !== pending.id) return;
    request = undefined;
    if (pending.draft !== untrack(value)) return;
    cached = { base, folders: reply[1] };
    untrack(() => batch(() => offer(reply[1], pending.backwards)));
  });
  onKey((key) => {
    if (focused() !== id || key.ctrl || key.logo || key.alt || dialogOpen()) return;
    if (key.key === "Tab" || key.key === "ISO_Left_Tab") batch(() => complete(key.shift || key.key === "ISO_Left_Tab"));
  });
  return (
    <view class="grow min-w-0">
      <TextField
        id={id}
        label={t("rover-path-location")}
        value={value}
        onChange={replace}
        onSubmit={submit}
        onCancel={() => (showing() ? clear() : cancel())}
        selectAll={selectAll}
      />
      {() =>
        showing() && (
          <popup
            side="bottom"
            align="start"
            gap={6}
            grab={false}
            onClose={clear}
            class="w-[300px] flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
            style={{ borderWidth: 1, borderColor: colors.line }}
          >
            <view
              class="flex-col"
              accessibility={{ role: "list", label: t("rover-path-matching") }}
              onScroll={(dy) => scroll((at) => Math.max(0, Math.min(choices().length - rows, at + Math.sign(dy))))}
            >
              {() => {
                const start = first();
                return choices()
                  .slice(start, start + rows)
                  .map((name, index) => (
                    <view
                      class="items-center gap-2 px-2.5 h-[34px] rounded-[9px] hover:bg-hover"
                      style={() => ({ background: selected() === start + index ? colors.selected : undefined })}
                      accessibility={{ role: "button", label: name }}
                      onClick={() => replace(base + name + "/")}
                    >
                      <Icon name="folder" size={16} color={colors.accent} />
                      <view class="grow min-w-0 text-sm truncate">{name}</view>
                    </view>
                  ));
              }}
            </view>
          </popup>
        )
      }
    </view>
  );
}
