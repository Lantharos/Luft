import { windowFullscreen } from "@lantharos/adler";
import { colors, enter, IconButton, SearchField, t } from "@lantharos/kontur";
import { FLOATS } from "../shell/dock.tsx";
import type { Find } from "./find.ts";

export const FIND = Symbol("find");
const EDGE = 12;
/** Where the top of the window ends when it floats over a full screen. */
const BELOW = 48 + FLOATS * 2;

/** Looks for words in the document. */
export function FindBar({ find }: { find: Find }) {
  const { words, search, total, current, searched, step, stop } = find;
  const said = () => {
    if (!words().trim()) return "";
    if (total()) return t("magpie-document-matches", { current: current() + 1, total: total() });
    return searched() ? t("magpie-document-no-matches") : "";
  };
  return (
    <view
      class="absolute items-center gap-1 p-1.5"
      style={() => ({
        inset: [windowFullscreen() ? BELOW : EDGE, EDGE, null, null],
        radius: 22,
        background: colors.popup,
        boxShadow: { y: 3, blur: 14, color: "#00000040" },
        ...enter(0, -8, 1, 160),
      })}
      accessibility={{ role: "group", label: t("magpie-document-find") }}
      onClick={() => {}}
      onScroll={() => {}}
      onDrag={{}}
    >
      <view style={{ width: 210 }}>
        <SearchField
          id={FIND}
          autoFocus
          selectAll
          label={t("magpie-document-find-label")}
          placeholder={t("magpie-document-find")}
          value={words}
          onChange={search}
          onSubmit={(shift) => step(shift ? -1 : 1)}
          onCancel={stop}
        />
      </view>
      {() => said() && <view class="text-caption text-muted tabular-nums px-1.5">{said}</view>}
      <IconButton
        icon="chevron-up"
        size={16}
        label={t("magpie-document-previous-match")}
        disabled={() => !total()}
        onClick={() => step(-1)}
      />
      <IconButton
        icon="chevron-down"
        size={16}
        label={t("magpie-document-next-match")}
        disabled={() => !total()}
        onClick={() => step(1)}
      />
      <IconButton icon="x" size={16} label={t("magpie-document-close-find")} onClick={stop} />
    </view>
  );
}
