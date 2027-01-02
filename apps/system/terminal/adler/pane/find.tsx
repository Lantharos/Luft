import { createEffect, createSignal, onCleanup, onKey, untrack } from "@lantharos/adler";
import { colors, focus, focused, IconButton, t, TextField } from "@lantharos/kontur";
import { findNext, findText, stopFinding } from "../commands.ts";
import { status } from "../sessions.ts";
import { find } from "../workspace/workspace.ts";

export function Find({ id }: { id: number }) {
  const field = Symbol("find");
  const [query, setQuery] = createSignal(untrack(status(id, "selected")) ?? "");
  const [matchCase, setMatchCase] = createSignal(false);
  const [regex, setRegex] = createSignal(false);
  const found = status(id, "found");
  createEffect(() => void findText(id, query(), matchCase(), regex()));
  onCleanup(() => void stopFinding(id));
  const step = (back: boolean) => void findNext(id, back);
  onKey((key) => {
    if (focused() !== field) return;
    if (key.key === "Return" || key.key === "KP_Enter") step(!key.shift);
    if (key.key === "Up" || key.key === "Down") step(key.key === "Up");
  });
  const place = () => {
    const at = found();
    if (!query() || !at) return "";
    const [current, count] = at;
    return count ? t("terminal-search-position", { index: current + 1, count }) : t("terminal-search-none");
  };
  return (
    <view class="absolute top-2 right-2 left-2 justify-end" onPointer={() => {}}>
      <view
        class="items-center gap-0.5 p-1 rounded-row bg-popup min-w-0"
        style={{ width: 390, boxShadow: { y: 3, blur: 14, color: "#00000038" } }}
      >
        <view class="grow min-w-0">
          <TextField
            compact
            autoFocus
            selectAll
            id={field}
            label={t("terminal-search-find")}
            value={query}
            onChange={setQuery}
            onCancel={() => {
              focus(null);
              find(null);
            }}
            trailing={<view class="text-caption text-muted tabular-nums pr-1 shrink-0">{place}</view>}
          />
        </view>
        <IconButton
          icon="case-sensitive"
          size={17}
          keepFocus
          label={t("terminal-search-match-case")}
          selected={matchCase}
          onClick={() => setMatchCase(!matchCase())}
        />
        <IconButton
          icon="regex"
          size={15}
          keepFocus
          label={t("terminal-search-regex")}
          selected={regex}
          onClick={() => setRegex(!regex())}
        />
        <view class="w-px h-4 mx-0.5" style={{ background: colors.line }} />
        <IconButton icon="go-up" size={15} keepFocus label={t("terminal-search-previous")} onClick={() => step(true)} />
        <IconButton icon="go-down" size={15} keepFocus label={t("terminal-search-next")} onClick={() => step(false)} />
        <IconButton icon="x" size={14} label={t("terminal-search-close")} onClick={() => find(null)} />
      </view>
    </view>
  );
}
