import { createSignal } from "@lantharos/adler";
import { enter, SearchField, t } from "@lantharos/kontur";
import { query, setQuery } from "./section.ts";

const [shown, show] = createSignal(false);

/** Whether the library is being searched. */
export const searching = shown;
export const startSearch = () => show(true);

export function stopSearch() {
  show(false);
  setQuery("");
}

/** Narrows down the section of the library that's shown. */
export function SearchBar() {
  return (
    <view style={{ width: 300, ...enter(16, 0, 1, 180) }}>
      <SearchField autoFocus label={t("magpie-search")} value={query} onChange={setQuery} onCancel={stopSearch} />
    </view>
  );
}
