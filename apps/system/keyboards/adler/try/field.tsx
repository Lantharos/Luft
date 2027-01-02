import {
  blurNode,
  createEffect,
  createMemo,
  createSignal,
  cursor,
  every,
  focusNode,
  measureText,
  motion,
  onCleanup,
  onKey,
  tone,
  untrack,
  type AdlerNode,
  type Child,
  type Key,
} from "@lantharos/adler";
import { displaysOn } from "@lantharos/adler/shell";
import { colors, createEditor, focus, focused, graphemes, IconButton, t } from "@lantharos/kontur";
import { linesOf } from "./lines.ts";

const font = { fontSize: 20, fontWeight: 500 };
const LINE = 28;
const PADDING = 16;
const SIDE = 20;
const CLEAR = 40;

/** What’s written in a field to try something, which types itself instead of leaving it to the system. */
export function createField() {
  const [text, write] = createSignal("");
  const editor = createEditor({ value: text, onChange: write, secret: () => false });
  const id = Symbol("try");
  const active = createMemo(() => focused() === id);
  return {
    id,
    text,
    editor,
    active,
    /** Writes what’s settled, and shows what isn’t yet. */
    write: (commit: string, preedit = "") =>
      editor.apply({ before: 0, after: 0, commit, preedit, marked: null }),
    before: () => untrack(() => text().slice(0, editor.begin())),
    /** Does what a key does in any field. */
    perform(key: Key) {
      if (key.key === "Return" || key.key === "KP_Enter") editor.apply({ before: 0, after: 0, commit: "\n", preedit: "", marked: null });
      else editor.press(key, active);
    },
    clear() {
      editor.endComposing();
      editor.apply({ before: editor.caret(), after: text().length - editor.caret(), commit: "", preedit: "", marked: null });
    },
  };
}

export type Field = ReturnType<typeof createField>;

interface TryFieldProps {
  field: Field;
  label: string;
  rows: number;
  /** Takes the room that’s left, as well as what its text needs. */
  fills?: boolean;
  /** Returns true for the keys it typed. */
  onKey: (key: Key) => boolean;
  onFocus: (focused: boolean) => void;
  /** Something was clicked or cleared in the middle of typing. */
  onAbandon?: () => void;
  /** What hangs over the place that’s typed at. */
  over?: Child;
}

const width = (text: string) => (text ? measureText(text, font).width : 0);

/** A place to type with what’s being made, before it’s used anywhere else. */
export function TryField(props: TryFieldProps) {
  const { field, label } = props;
  const { id, text, editor, active } = field;
  const { caret, composing, begin, end, move } = editor;
  const [room, resize] = createSignal(0);
  const [lit, illuminate] = createSignal(true);
  createEffect(() => {
    illuminate(true);
    if (!active() || !displaysOn() || motion() !== "full" || begin() !== end()) return;
    text();
    caret();
    onCleanup(every(530, () => illuminate((on) => !on)));
  });

  const shown = createMemo(() => {
    const preedit = composing()?.preedit ?? "";
    return { text: text().slice(0, caret()) + preedit + text().slice(caret()), caret: caret() + preedit.length, preedit };
  });
  const lines = createMemo(() => (room() ? linesOf(shown().text, room() - CLEAR, font) : []));
  /** Where a place in the text is. Between two lines it’s at the start of the second. */
  function place(at: number) {
    const all = lines();
    const row = Math.max(0, all.findLastIndex(({ from }) => from <= at));
    return { row, x: width(shown().text.slice(all[row]?.from ?? 0, at)) };
  }
  const spot = createMemo(() => place(shown().caret));
  const pieces = (from: number, to: number) =>
    lines().flatMap((line, row) => {
      const [start, stop] = [Math.max(from, line.from), Math.min(to, line.to)];
      if (start >= stop) return [];
      const x = width(shown().text.slice(line.from, start));
      return [{ row, x, width: width(shown().text.slice(line.from, stop)) - x }];
    });

  function nearest(x: number, y: number) {
    const all = lines();
    const line = all[Math.max(0, Math.min(all.length - 1, Math.floor(y / LINE)))]!;
    const written = text().slice(line.from, line.to);
    let previous = 0;
    for (const { index, segment } of graphemes(written)) {
      const next = width(written.slice(0, index + segment.length));
      if (x < (previous + next) / 2) return line.from + index;
      previous = next;
    }
    return line.to;
  }

  onKey((key) => {
    if (!active()) return;
    if (props.onKey(key)) return true;
    if (key.key === "Escape") focus(null);
    else if (key.key === "Up" || key.key === "Down") {
      const { row, x } = place(caret());
      move(nearest(x, (row + (key.key === "Up" ? -1 : 1) + 0.5) * LINE), key.shift);
    } else if (!key.alt && !key.logo) field.perform(key);
    else return;
    return key.key !== "Tab" && key.key !== "ISO_Left_Tab";
  });

  let inside = false;
  let pointer = { x: 0, y: 0 };
  onCleanup(() => {
    if (untrack(active)) focus(null);
    if (inside) cursor("default");
  });
  const node = (
    <view
      typing
      class="shrink-0 rounded-group"
      style={() => ({
        grow: props.fills ? 1 : 0,
        minHeight: Math.max(props.rows, lines().length) * LINE + 2 * PADDING,
        background: active() ? colors.recess : colors.field,
        borderWidth: 1.5,
        borderColor: active() ? colors.accent : "#00000000",
        hover: active() ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "textbox", label, value: text() })}
      onFocus={(on) => {
        if (on) focus(id);
        else if (active()) focus(null);
      }}
      onClick={() => focus(id)}
      onHover={(over) => {
        inside = over;
        cursor(over ? "text" : "default");
      }}
      onDrag={{
        start: (x, y) => {
          pointer = { x: x - SIDE, y: y - PADDING };
          focus(id);
          if (composing()) props.onAbandon?.();
          move(nearest(pointer.x, pointer.y));
        },
        move: (dx, dy) => move(nearest(pointer.x + dx, pointer.y + dy), true),
      }}
    >
      <view
        class="absolute"
        style={{ inset: [PADDING, SIDE, PADDING, SIDE] }}
        onLayout={resize}
      >
        {() => !shown().text && <view class="absolute text-muted" style={{ ...font, lineHeight: 1.4 }}>{label}</view>}
        {() =>
          active() &&
          begin() !== end() &&
          !composing() &&
          pieces(begin(), end()).map(({ row, x, width }) => (
            <view
              class="absolute"
              style={{ x, y: row * LINE, width, height: LINE, radius: 4, background: tone(colors.accent) + "55" }}
            />
          ))
        }
        {() =>
          lines().map(({ from, to }, row) => (
            <view class="absolute" style={{ ...font, lineHeight: 1.4, y: row * LINE }}>
              {shown().text.slice(from, to)}
            </view>
          ))
        }
        {() => {
          const { preedit, caret } = shown();
          return (
            preedit &&
            pieces(caret - preedit.length, caret).map(({ row, x, width }) => (
              <view
                class="absolute bg-accent rounded-full"
                style={{ x, y: row * LINE + LINE - 3, width, height: 2 }}
              />
            ))
          );
        }}
        <view class="absolute" style={() => ({ x: spot().x, y: spot().row * LINE, width: 2, height: LINE })}>
          {() =>
            active() &&
            begin() === end() && (
              <view
                class="absolute bg-text rounded-full"
                style={() => ({ inset: [3, 0, 3, 0], opacity: lit() ? 1 : 0 })}
              />
            )
          }
          {props.over}
        </view>
      </view>
      {() =>
        shown().text && (
          <view class="absolute" style={{ inset: [12, 10, null, null] }}>
            <IconButton
              icon="x"
              size={16}
              label={t("keyboards-try-clear")}
              onClick={() => {
                field.clear();
                props.onAbandon?.();
                focus(id);
              }}
            />
          </view>
        )
      }
    </view>
  ) as AdlerNode;
  createEffect(() => {
    if (!active()) return;
    focusNode(node);
    untrack(() => props.onFocus(true));
    onCleanup(() => {
      editor.endComposing();
      blurNode(node);
      untrack(() => props.onFocus(false));
    });
  });
  return node;
}
