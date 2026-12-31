import {
  copyText,
  createEffect,
  cursor,
  onCleanup,
  onKey,
  selectAll,
  selectedText,
  shortcutKey,
  tone,
  type AdlerNode,
  type Child,
  type Style,
} from "@lantharos/adler";
import { focus, textFocused } from "../input/focus.ts";
import { createContextMenu } from "../overlay/menu.tsx";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { pointedLink } from "./link.ts";

/** Copies selected text with Ctrl+C. `Shell` does this for everything inside it. */
export function copySelection() {
  createEffect(() => {
    if (selectedText()) focus(null);
  });
  onKey((key) => {
    if (key.ctrl && shortcutKey(key) === "c" && !textFocused() && selectedText()) copyText(selectedText());
  });
}

/** Holds content people may want to copy a part of, such as a log or release notes. Labels and headings stay outside. */
export function Selectable({ children, style }: { children: Child; style?: Style }): Child {
  let inside = false;
  onCleanup(() => inside && cursor("default"));
  const { onMenu, menu } = createContextMenu(() => {
    const link = pointedLink();
    return [
      ...(link ? [[{ label: t("ui-edit-copy-link"), icon: "link", run: () => copyText(link) }]] : []),
      [
        {
          label: t("ui-edit-copy"),
          icon: "copy",
          hint: t("ui-key-ctrl") + "+C",
          disabled: !selectedText(),
          run: () => copyText(selectedText()),
        },
        { label: t("ui-edit-select-all"), icon: "square-dashed-text", run: () => selectAll(area) },
      ],
    ];
  });
  const area = (
    <view
      class="flex-col min-w-0"
      style={style}
      selectable={() => tone(colors.accent) + "55"}
      onHover={(over) => {
        inside = over;
        cursor(over ? "text" : "default");
      }}
      onMenu={onMenu}
    >
      {children}
      {menu}
    </view>
  ) as AdlerNode;
  return area;
}
