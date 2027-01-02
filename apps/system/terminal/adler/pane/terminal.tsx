import {
  after,
  blurNode,
  createEffect,
  createMemo,
  createSignal,
  every,
  focusNode,
  onCleanup,
  textInput,
  textScale,
  untrack,
  windowFocused,
  type Accessor,
  type AdlerNode,
  type GridFit,
} from "@lantharos/adler";
import { displaysOn, post } from "@lantharos/adler/shell";
import {
  colors,
  createContextMenu,
  dialogOpen,
  frameRadius,
  Scrollbar,
  t,
  textFocused,
  type Scroller,
} from "@lantharos/kontur";
import { backdrop, LINE_HEIGHT, settings, shades } from "../preferences/settings.ts";
import { request, status } from "../sessions.ts";
import { closePane, paste, pasteInto } from "../workspace/actions.tsx";
import { shellWords } from "../workspace/paste.ts";
import { find, finding, show, splitPane, start } from "../workspace/workspace.ts";
import { Find } from "./find.tsx";
import { changesOthers, mouse, press, sendReleases } from "./input.ts";
import { Pinned } from "./pinned.tsx";

const LEFT = 18;
const TOP = 12;
const RIGHT = 14;
/** How many rows one notch of a mouse wheel scrolls. */
const WHEEL_ROWS = 3;
const BLINK = 530;
/** After so many blinks without a key, the cursor stays on. */
const BLINKS = 20;
const FLASH = 180;

interface TerminalProps {
  id: number;
  /** Whether this is the pane of the tab that is typed in. */
  active: Accessor<boolean>;
  alone: Accessor<boolean>;
}

/** The panes whose shell runs, which stays so while their tab is out of sight. */
const running = new Set<number>();

function menuOf(id: number) {
  const selected = status(id, "selected");
  const key = (name: string) => `${t("ui-key-ctrl")}+${t("ui-key-shift")}+${name}`;
  return createContextMenu(() => [
    [
      {
        label: t("terminal-menu-copy"),
        icon: "copy",
        trailing: key("C"),
        disabled: selected() === null,
        onClick: () => request(id, "copy"),
      },
      { label: t("terminal-menu-paste"), icon: "clipboard-paste", trailing: key("V"), onClick: () => pasteInto(id) },
      {
        label: t("terminal-menu-select-all"),
        icon: "square-dashed-text",
        trailing: key("A"),
        onClick: () => request(id, "selectAll"),
      },
      { label: t("terminal-menu-find"), icon: "search", trailing: key("F"), onClick: () => find(id) },
    ],
    [
      {
        label: t("terminal-menu-split-right"),
        icon: "sidebar-show-right",
        trailing: key("D"),
        onClick: () => splitPane("row"),
      },
      {
        label: t("terminal-menu-split-down"),
        icon: "panel-bottom",
        trailing: key("E"),
        onClick: () => splitPane("column"),
      },
    ],
    [
      { label: t("terminal-menu-clear"), icon: "eraser", trailing: key("K"), onClick: () => request(id, "clear") },
      { label: t("terminal-menu-close"), icon: "x", trailing: key("W"), onClick: () => closePane(id) },
    ],
  ]);
}

export function Terminal({ id, active, alone }: TerminalProps) {
  const [cell, setCell] = createSignal(20);
  const [lit, light] = createSignal(true);
  const [pressed, note] = createSignal(0);
  const [flashing, flash] = createSignal(false);
  const [near, approach] = createSignal(false);
  const typing = createMemo(() => active() && windowFocused() && !textFocused() && !dialogOpen());
  const blinks = status(id, "blinks");
  const bells = status(id, "bells");
  const failed = status(id, "failed");
  const error = status(id, "error");
  const context = menuOf(id);

  function fit({ columns, rows, cellWidth, cellHeight, scale }: GridFit) {
    setCell(cellHeight);
    const size = { columns, rows, cell: [cellWidth, cellHeight].map((side) => Math.round(side * scale)), scale };
    if (running.has(id)) return request(id, "fit", size);
    running.add(id);
    post("terminal.open", { id, ...untrack(() => start(id)), ...size });
    look();
  }
  const look = () => untrack(() => tellLook(true));
  function tellLook(visible: boolean) {
    request(id, "look", { visible, focused: typing(), seen: visible && windowFocused() });
  }
  createEffect(() => tellLook(true));
  onCleanup(() => request(id, "look", { visible: false, focused: false, seen: false }));

  createEffect(() => {
    pressed();
    light(true);
    if (!typing() || !blinks() || !displaysOn()) return;
    let left = BLINKS;
    const stop = every(BLINK, () => {
      light((on) => !on);
      if (!--left) stop();
    });
    onCleanup(stop);
  });

  let heard = untrack(bells);
  createEffect(() => {
    const now = bells();
    if (now === heard) return;
    heard = now;
    flash(true);
    onCleanup(after(FLASH, () => flash(false)));
  });

  const pointer = mouse({ id, origin: [LEFT, TOP], openMenu: context.onMenu, focus: () => show(id) });
  const scroll = status(id, "scroll");
  const rows = () => scroll() ?? [0, 0, 0];
  const end = () => Math.max(0, rows()[2] - rows()[1]) * cell();
  const to = (top: number) => {
    const [, shown, total] = rows();
    const row = Math.round(top / cell());
    request(id, "scrollTo", { row: row >= total - shown ? null : Math.max(0, row) });
  };
  const scroller: Pick<Scroller, "offset" | "end" | "visible" | "content" | "to" | "by"> = {
    offset: () => rows()[0] * cell(),
    end,
    visible: () => rows()[1] * cell(),
    content: () => rows()[2] * cell(),
    to,
    by: (delta) => to(rows()[0] * cell() + delta),
  };

  let dragged = 0;
  const grid = (
    <grid
      class="absolute"
      style={{ inset: [TOP, RIGHT, TOP - 4, LEFT] }}
      view={() => ({
        source: id,
        fontFamily: "mono",
        fontSize: settings().fontSize * textScale(),
        lineHeight: LINE_HEIGHT,
        caret: !typing() ? "hollow" : lit() ? "solid" : "hidden",
      })}
      onFit={fit}
    />
  ) as AdlerNode;
  const pane = (
    <view
      typing
      class="absolute inset-0 overflow-hidden"
      style={() => ({
        radius: frameRadius,
        background: backdrop(),
        boxShadow: { y: 2, blur: 13, color: "#00000018" },
      })}
      accessibility={{ role: "textbox", label: t("terminal-desktop-app-name") }}
      onFocusKey={(key) => {
        if (changesOthers(key)) return false;
        note((count) => count + 1);
        press(id, key);
        return true;
      }}
      onHover={(over) => {
        pointer.onHover(over);
        approach(over);
      }}
      onPointer={pointer.onPointer}
      onMenu={context.onMenu}
      onScroll={(delta, _, notches) => pointer.scroll(notches ? notches * WHEEL_ROWS : delta / cell(), notches)}
      onDrag={{
        start: () => {
          dragged = 0;
          show(id);
        },
        move: (_, dy) => {
          pointer.scroll((dragged - dy) / cell(), 0);
          dragged = dy;
        },
      }}
      onFiles={{
        drop: (uris) => {
          show(id);
          const paths = uris
            .filter((uri) => uri.startsWith("file://"))
            .map((uri) => decodeURIComponent(new URL(uri).pathname));
          if (paths.length) paste(id, shellWords(paths) + " ");
        },
      }}
    >
      <view class="absolute inset-0" style={() => ({ opacity: alone() || active() ? 1 : 0.6 })}>
        {grid}
        {() =>
          failed()?.map((row) => (
            <view
              class="absolute size-[5px] rounded-full"
              style={{ inset: [TOP + (row + 0.5) * cell() - 2.5, null, null, 7], background: colors.danger }}
            />
          ))
        }
      </view>
      <Scrollbar scroller={scroller as Scroller} near={near} />
      {() =>
        error() && (
          <view class="absolute inset-0 items-center justify-center p-6" style={{ color: shades().foreground }}>
            {t("terminal-desktop-shell-failed", { error: error()! })}
          </view>
        )
      }
      {() => (finding() === id ? <Find id={id} /> : <Pinned id={id} end={() => TOP + cell()} />)}
      {() => flashing() && <view class="absolute inset-0" style={{ background: shades().foreground, opacity: 0.08 }} />}
      {context.menu}
    </view>
  ) as AdlerNode;

  createEffect(() => {
    if (!typing()) return;
    focusNode(pane);
    sendReleases(id);
    textInput(
      grid,
      () => ({ text: "", caret: 0, anchor: 0 }),
      ({ commit, preedit }) => {
        if (commit) request(id, "type", { text: commit });
        request(id, "compose", { text: preedit });
      },
    );
    onCleanup(() => blurNode(pane));
  });
  return pane;
}
