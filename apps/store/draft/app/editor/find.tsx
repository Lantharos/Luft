import { createEffect, createSignal, onCleanup, onKey, type TextDocument } from "@lantharos/adler";
import { Button, colors, focus, focused, IconButton, t, TextField } from "@lantharos/kontur";
import { query, replace, replacing, search, searchField, setQuery } from "./search.ts";

const [replacement, setReplacement] = createSignal("");
const [matchCase, setMatchCase] = createSignal(false);
const [wholeWords, setWholeWords] = createSignal(false);
const [pattern, setPattern] = createSignal(false);

/** Looks for a text in a document, and puts another in its place. */
export function Find({ document }: { document: TextDocument }) {
  const { state, findNext, findPrevious } = document;
  let typed = false;
  createEffect(() => {
    document.find(query(), {
      matchCase: matchCase(),
      wholeWords: wholeWords(),
      pattern: pattern(),
      select: typed,
    });
    typed = true;
  });
  onCleanup(() => document.find(""));
  onKey(({ key, shift }) => {
    if (focused() !== searchField || (key !== "Return" && key !== "KP_Enter")) return;
    if (shift) findPrevious();
    else findNext();
  });
  const close = () => {
    focus(null);
    search(false);
  };
  const found = () => {
    const { matches: total, currentMatch: current, searching, badPattern } = state();
    if (!query()) return "";
    if (badPattern) return t("draft-search-invalid");
    if (searching) return t("draft-search-at-least", { count: total });
    return total ? t("draft-search-current", { current, total }) : t("draft-search-none");
  };
  return (
    <view class="shrink-0 flex-col gap-1 m-2 mb-0 p-1 rounded-row bg-raised min-w-0">
        <view class="items-center gap-0.5">
          <IconButton
            icon="arrow-left-right"
            size={15}
            keepFocus
            label={t("draft-command-replace")}
            selected={replacing}
            onClick={() => replace(!replacing())}
          />
          <view class="grow min-w-0">
            <TextField
              compact
              autoFocus
              selectAll
              id={searchField}
              label={t("draft-search-find")}
              value={query}
              onChange={setQuery}
              onCancel={close}
              trailing={<view class="text-caption text-muted tabular-nums pr-1 shrink-0">{found}</view>}
            />
          </view>
          <IconButton
            icon="case-sensitive"
            size={17}
            keepFocus
            label={t("draft-search-match-case")}
            selected={matchCase}
            onClick={() => setMatchCase(!matchCase())}
          />
          <IconButton
            icon="whole-word"
            size={16}
            keepFocus
            label={t("draft-search-whole-word")}
            selected={wholeWords}
            onClick={() => setWholeWords(!wholeWords())}
          />
          <IconButton
            icon="regex"
            size={15}
            keepFocus
            label={t("draft-search-regex")}
            selected={pattern}
            onClick={() => setPattern(!pattern())}
          />
          <view class="w-px h-4 mx-0.5" style={{ background: colors.line }} />
          <IconButton icon="go-up" size={15} keepFocus label={t("draft-search-previous")} onClick={findPrevious} />
          <IconButton icon="go-down" size={15} keepFocus label={t("draft-search-next")} onClick={findNext} />
          <IconButton icon="x" size={15} label={t("draft-search-close")} onClick={close} />
        </view>
        {() =>
          replacing() && (
            <view class="items-center gap-1.5" style={{ padding: [0, 4, 0, 35] }}>
              <view class="grow min-w-0">
                <TextField
                  compact
                  label={t("draft-search-replacement")}
                  value={replacement}
                  onChange={setReplacement}
                  onSubmit={() => document.replace(replacement())}
                  onCancel={close}
                />
              </view>
              <Button label={t("draft-search-replace")} onClick={() => document.replace(replacement())} />
              <Button label={t("draft-search-replace-all")} onClick={() => void document.replaceAll(replacement())} />
            </view>
          )
        }
    </view>
  );
}
