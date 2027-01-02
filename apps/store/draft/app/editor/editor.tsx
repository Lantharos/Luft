import {
  createEffect,
  createMemo,
  createSignal,
  focusNode,
  scrollEditor,
  scrollEditorBy,
  type AdlerNode,
  type EditorScroll,
} from "@lantharos/adler";
import { createContextMenu, dialogOpen, Scrollbar, t, type IconName } from "@lantharos/kontur";
import { settings } from "../commands.ts";
import { titleOf } from "../names.ts";
import { zoom } from "../settings.ts";
import type { Tab } from "../workspace/tabs.ts";
import { Details } from "./details.tsx";
import { DiskBar } from "./disk.tsx";
import { Find } from "./find.tsx";
import { editorColors, looks } from "./looks.ts";
import { searching } from "./search.ts";

const NOWHERE: EditorScroll = { top: 0, height: 0, left: 0, width: 0, visibleWidth: 0, visibleHeight: 0 };

type Edit = "undo" | "redo" | "cut" | "copy" | "paste" | "select-all";

interface EditorProps {
  tab: Tab;
  /** Hears how far down it is, from 0 to 1. */
  onShare: (share: number) => void;
}

/** The text of a document, to write in. */
export function Editor({ tab, onShare }: EditorProps) {
  const open = tab.open!;
  const { document, file } = open;
  const prose = createMemo(() => file().prose);
  const plain = () => !prose();
  const [scroll, follow] = createSignal(NOWHERE);
  const [near, approach] = createSignal(false);
  const end = createMemo(() => Math.max(0, scroll().height - scroll().visibleHeight));
  const edit = (id: Edit, icon: IconName, letter: string, onClick: () => void, disabled = false) => ({
    label: t(`kontur-edit-${id}`),
    icon,
    trailing: t("kontur-key-ctrl") + "+" + letter,
    disabled,
    onClick,
  });
  const { onMenu, menu } = createContextMenu(() => {
    const { canUndo, canRedo, selected } = document.state();
    return [
      [
        edit("undo", "undo-2", "Z", () => document.run("undo"), !canUndo),
        edit("redo", "redo-2", "Y", () => document.run("redo"), !canRedo),
      ],
      [
        edit("cut", "scissors", "X", document.cut, !selected),
        edit("copy", "copy", "C", document.copy, !selected),
        edit("paste", "clipboard-paste", "V", document.paste),
      ],
      [edit("select-all", "square-dashed-text", "A", () => document.run("selectAll"))],
    ];
  });
  const text = (
    <textEditor
      class="grow min-h-0"
      style={() => {
        const size = settings().textSize;
        return prose()
          ? { family: "sans", fontSize: size + 1, fontWeight: 450, lineHeight: 1.4, padding: [22, 28, 0, 28] }
          : { family: "mono", fontSize: size, fontWeight: 400, lineHeight: 1.3, padding: [12, 20, 0, 8] };
      }}
      accessibility={() => ({ role: "textbox", label: titleOf(file()) })}
      document={document}
      wrap={() => prose() || settings().wrap}
      lineNumbers={plain}
      folding={plain}
      currentLine={plain}
      marks={plain}
      roomBelow={0.4}
      colors={editorColors}
      looks={looks}
      onMenu={onMenu}
      onZoom={zoom}
      onScroll={(now) => {
        follow(now);
        onShare(now.top / Math.max(1, now.height - now.visibleHeight));
      }}
    />
  ) as AdlerNode;
  createEffect(() => searching() || dialogOpen() || focusNode(text));
  return (
    <view class="grow min-w-0 min-h-0 flex-col">
      <DiskBar tab={tab} open={open} />
      {() => searching() && <Find document={document} />}
      <view class="grow min-w-0 min-h-0 flex-col" onHover={approach}>
        {text}
        <Scrollbar
          scroller={{
            offset: () => scroll().top,
            visible: () => scroll().visibleHeight,
            content: () => scroll().height,
            end,
            to: (top) => scrollEditor(text, { top }),
            by: (delta) => scrollEditorBy(text, 0, delta),
          }}
          near={near}
        />
        <Details open={open} />
        {menu}
      </view>
    </view>
  );
}
