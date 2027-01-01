import {
  createEffect,
  createMemo,
  createSignal,
  cursor,
  displaysOn,
  every,
  motion,
  measureText,
  onCleanup,
  onKey,
  focusNode,
  blurNode,
  textInput,
  tone,
  tw,
  untrack,
  type Accessor,
  type AdlerNode,
  type Child,
} from "@lantharos/adler";
import { ContextMenu, type MenuItem } from "../overlay/menu.tsx";
import { colors } from "../theme/colors.ts";
import { active as on, type Flag } from "../theme/flag.ts";
import { t } from "../theme/locale.ts";
import { enter } from "../theme/motion.ts";
import { DOUBLE_CLICK } from "./clicks.ts";
import { createEditor, graphemes, type Editor } from "./editor.ts";
import { focus, focused, search, setFieldSubmits } from "./focus.ts";

export interface FieldProps {
  label: string;
  value: Accessor<string>;
  onChange: (text: string) => void;
  onSubmit?: () => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  selectAll?: boolean;
  initialSelectionEnd?: number;
  compact?: boolean;
  /** Hides the text and keeps it off the clipboard. */
  secret?: Flag;
  placeholder?: string | Accessor<string>;
  leading?: Child;
  trailing?: Child;
  id?: symbol;
}

const font = { fontSize: 14.5, fontWeight: 500 };
const width = (text: string) => (text ? measureText(text, font).width : 0);

function editMenu(editor: Editor, secret: boolean, allowed: () => boolean): MenuItem[][] {
  const { selected } = editor;
  const item = (id: string, icon: string, letter: string, run: () => void, enabled = true) => ({
    label: t("ui-edit-" + id),
    icon,
    hint: t("ui-key-ctrl") + "+" + letter,
    disabled: !enabled,
    run,
  });
  return [
    secret
      ? []
      : [
          item("undo", "undo-2", "Z", editor.undo, editor.canUndo()),
          item("redo", "redo-2", "Y", editor.redo, editor.canRedo()),
        ],
    [
      item("cut", "scissors", "X", editor.cut, selected() && !secret),
      item("copy", "copy", "C", editor.copy, selected() && !secret),
      item("paste", "clipboard-paste", "V", () => editor.paste(allowed)),
    ],
    [item("select-all", "square-dashed-text", "A", editor.selectAll)],
  ].filter((group) => group.length);
}

export function TextField(props: FieldProps) {
  const id = props.id ?? Symbol(props.label);
  const { value } = props;
  const secret = () => on(props.secret);
  const active = createMemo(() => focused() === id);
  const editor = createEditor({ value, onChange: props.onChange, secret });
  const { caret, composing, begin, end, move, selectAll } = editor;
  const [menu, open] = createSignal<{ x: number; y: number } | null>(null);
  const [lit, illuminate] = createSignal(true);
  createEffect(() => {
    illuminate(true);
    if (!active() || !displaysOn() || motion() !== "full" || begin() !== end()) return;
    value();
    caret();
    onCleanup(every(530, () => illuminate((on) => !on)));
  });

  const shown = (text: string) => (secret() ? "•".repeat(graphemes(text).length) : text);
  const measure = (text: string) => width(shown(text));
  const upTo = (at: number) => value().slice(0, at);
  const line = createMemo(() => {
    const typing = composing();
    if (!typing) return { text: value(), from: begin(), to: end(), drawn: null };
    const { preedit, marked } = typing;
    const start = caret();
    return {
      text: upTo(start) + preedit + value().slice(start),
      from: start + (marked?.[0] ?? preedit.length),
      to: start + (marked?.[1] ?? preedit.length),
      drawn: [start, start + preedit.length] as const,
    };
  });
  const blank = createMemo(() => !line().text);
  const edge = (at: number) => measure(line().text.slice(0, at));
  const from = createMemo(() => edge(line().from));
  const to = createMemo(() => edge(line().to));
  const caretEdge = () => (composing() || caret() === end() ? to() : from()) + 3;

  if (props.autoFocus) focus(id);
  let started = false;
  createEffect(() => {
    if (!active()) {
      started = false;
      return;
    }
    const length = value().length;
    if (started && !editor.changed()) return;
    if (!started && props.initialSelectionEnd !== undefined)
      editor.select(0, Math.min(length, props.initialSelectionEnd));
    else if (!started && props.selectAll) selectAll();
    else move(length);
    started = true;
    editor.forget();
  });

  let inside = false;
  let lastClick: { time: number; x: number } | undefined;
  onCleanup(() => {
    if (active()) focus(null);
    if (inside) cursor("default");
  });
  onKey((key) => {
    if (!active() || key.logo || key.alt) return;
    lastClick = undefined;
    if (key.key === "Return" || key.key === "KP_Enter") props.onSubmit?.();
    else if (key.key === "Escape") {
      if (props.onCancel) props.onCancel();
      else focus(null);
    } else if (key.key === "Menu" || (key.key === "F10" && key.shift)) open({ x: 16, y: 18 });
    else editor.press(key, active);
  });

  let pointer = 0;
  let dragWidth = 0;
  function nearest(x: number, scrolled = true) {
    const target = scrolled ? x + Math.max(0, caretEdge() - dragWidth) : x;
    let previous = 0;
    for (const part of graphemes(value())) {
      const next = measure(upTo(part.index + part.segment.length));
      if (target < (previous + next) / 2) return part.index;
      previous = next;
    }
    return value().length;
  }
  function click() {
    const time = Date.now();
    if (lastClick && time - lastClick.time <= DOUBLE_CLICK && Math.abs(lastClick.x - pointer) <= 5) {
      lastClick = undefined;
      selectAll();
    } else lastClick = { time, x: pointer };
  }

  const caretPlace = (
    <view
      class="absolute h-[19px]"
      style={() => ({ settle: "follow", x: from(), width: Math.max(1.5, to() - from()) })}
    >
      {() =>
        active() && (
          <view
            class="absolute inset-0"
            style={() => ({
              radius: 3,
              opacity: lit() ? 1 : 0,
              background: line().from === line().to ? colors.text : tone(colors.accent) + "55",
            })}
          />
        )
      }
    </view>
  ) as AdlerNode;
  const field = (
    <view
      typing
      onFocus={(on) => {
        if (on) focus(id);
        else if (active()) focus(null);
      }}
      style={() => ({
        ...(props.compact
          ? tw("grow w-0 min-w-0 items-center h-7 px-1.5")
          : tw("grow min-w-0 shrink-0 items-center h-9 px-4 gap-2")),
        radius: props.compact ? 7 : 18,
        background: active() ? colors.recess : id === search ? colors.control : colors.field,
        borderWidth: 1.5,
        borderColor: active() ? colors.accent : "#00000000",
        hover: {
          background: active() ? colors.recess : id === search ? colors.controlHover : colors.hover,
        },
        pressed: { background: colors.recess, borderColor: colors.accent },
      })}
      accessibility={() => ({ role: "textbox", label: props.label, value: secret() ? "" : value() })}
      onClick={() => focus(id)}
      onMenu={(x, y) => {
        focus(id);
        open({ x, y });
      }}
      onHover={(value) => {
        inside = value;
        cursor(value ? "text" : "default");
      }}
    >
      {props.leading}
      <view
        class="grow w-0 min-w-0 h-full items-center justify-end overflow-hidden"
        onClick={click}
        onDrag={{
          start: (x, _y, width) => {
            pointer = x;
            dragWidth = width;
            const wasActive = active();
            focus(id);
            if (!composing() && (wasActive || !props.selectAll)) move(nearest(x, wasActive));
          },
          move: (dx) => {
            if (Math.abs(dx) > 5) lastClick = undefined;
            if (!composing()) move(nearest(pointer + dx), true);
          },
        }}
      >
        {() =>
          blank() && (
            <view class="absolute w-full text-muted text-body truncate" style={enter(0, 0, 1, 140)}>
              {props.placeholder ?? props.label}
            </view>
          )
        }
        <view class="shrink-0 items-center" style={() => ({ minWidth: "100%", width: active() ? caretEdge() : 0 })}>
          {caretPlace}
          <view class="text-text shrink-0" style={font}>
            {() => shown(line().text)}
          </view>
          {() => {
            const drawn = line().drawn;
            return (
              drawn && (
                <view
                  class="absolute h-[1.5px] bg-text"
                  style={{ x: edge(drawn[0]), y: 10, width: edge(drawn[1]) - edge(drawn[0]) }}
                />
              )
            );
          }}
        </view>
      </view>
      {props.trailing}
      {() => {
        const at = menu();
        return (
          at && (
            <ContextMenu
              {...at}
              groups={untrack(() => editMenu(editor, secret(), active))}
              onClose={() => open(null)}
            />
          )
        );
      }}
    </view>
  ) as AdlerNode;
  createEffect(() => {
    if (!active()) return;
    focusNode(field);
    setFieldSubmits(!!props.onSubmit);
    textInput(
      caretPlace,
      () => ({ text: value(), caret: caret(), anchor: editor.anchor(), secret: secret() }),
      editor.apply,
    );
    onCleanup(() => {
      editor.endComposing();
      blurNode(field);
      setFieldSubmits(false);
    });
  });
  return field;
}
