import {
  tw,
  copyText,
  pasteText,
  batch,
  createEffect,
  createMemo,
  createSignal,
  untrack,
  cursor,
  displaysOn,
  every,
  motion,
  measureText,
  onCleanup,
  onKey,
  focusNode,
  blurNode,
  type Accessor,
  type AdlerNode,
  type Child,
} from "@lantharos/adler";
import { enter } from "../theme/motion.ts";
import { colors } from "../theme/colors.ts";
import { focus, focused, search, setFieldSubmits } from "./focus.ts";

interface FieldProps {
  label: string;
  value: Accessor<string>;
  onChange: (text: string) => void;
  onSubmit?: () => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  selectAll?: boolean;
  initialSelectionEnd?: number;
  compact?: boolean;
  secret?: boolean;
  placeholder?: string;
  leading?: Child;
  trailing?: Child;
  id?: symbol;
}

const font = { fontSize: 14.5, fontWeight: 500 };
const width = (text: string) => (text ? measureText(text, font).width : 0);
const boundaries = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function TextField(props: FieldProps) {
  const id = props.id ?? Symbol(props.label);
  let lastClick: { time: number; x: number } | undefined;
  const active = createMemo(() => focused() === id);
  const [anchor, setAnchor] = createSignal(0);
  const [caret, setCaret] = createSignal(0);
  const [lit, illuminate] = createSignal(true);
  createEffect(() => {
    illuminate(true);
    if (!active() || !displaysOn() || motion() !== "full" || anchor() !== caret()) return;
    props.value();
    onCleanup(every(530, () => illuminate((on) => !on)));
  });
  const begin = () => Math.min(anchor(), caret());
  const end = () => Math.max(anchor(), caret());
  const shown = (value: string) => (props.secret ? "•".repeat(Array.from(boundaries.segment(value)).length) : value);
  const measure = (value: string) => width(shown(value));
  const before = createMemo(() => measure(props.value().slice(0, begin())));
  const after = createMemo(() => measure(props.value().slice(0, end())));
  const caretEdge = () => (caret() >= anchor() ? after() : before()) + 3;
  const move = (pos: number, extend = false) =>
    batch(() => {
      setCaret(pos);
      if (!extend) setAnchor(pos);
    });
  const selectAll = () =>
    batch(() => {
      setAnchor(0);
      setCaret(props.value().length);
    });
  let draft: string | undefined;
  const replace = (text: string, from = begin(), to = end()) => {
    const value = props.value();
    batch(() => {
      draft = value.slice(0, from) + text + value.slice(to);
      props.onChange(draft);
      move(from + text.length);
    });
  };
  const step = (i: number, dir: number, word: boolean) => {
    const s = props.value();
    if (word) {
      if (dir === -1) return i - (s.slice(0, i).match(/(?:[^\s/]+|\/+)?\s*$/u)?.[0].length ?? 0);
      return i + (s.slice(i).match(/^\s*(?:[^\s/]+|\/+)?/u)?.[0].length ?? 0);
    }
    const part = boundaries.segment(s).containing(dir === -1 ? i - 1 : i);
    return part ? part.index + (dir === 1 ? part.segment.length : 0) : i;
  };
  if (props.autoFocus) focus(id);
  createEffect(() => {
    if (!active()) {
      lastClick = undefined;
      draft = undefined;
      return;
    }
    const value = props.value();
    if (draft === value) return;
    if (draft === undefined && props.initialSelectionEnd !== undefined) {
      setAnchor(0);
      setCaret(Math.min(value.length, props.initialSelectionEnd));
    } else if (draft === undefined && props.selectAll) untrack(selectAll);
    else move(value.length);
    draft = value;
  });
  let inside = false;
  onCleanup(() => {
    if (active()) focus(null);
    if (inside) cursor("default");
  });
  onKey((key) => {
    if (!active() || key.logo || key.alt) return;
    lastClick = undefined;
    const selected = begin() !== end();
    switch (key.key) {
      case "Return":
      case "KP_Enter":
        props.onSubmit?.();
        return;
      case "Escape":
        if (props.onCancel) props.onCancel();
        else focus(null);
        return;
      case "Home":
        move(0, key.shift);
        return;
      case "End":
        move(props.value().length, key.shift);
        return;
      case "Left":
      case "Right": {
        const left = key.key === "Left";
        move(!key.shift && selected ? (left ? begin() : end()) : step(caret(), left ? -1 : 1, key.ctrl), key.shift);
        return;
      }
      case "BackSpace":
      case "Delete":
        if (selected) replace("");
        else if (key.key === "BackSpace") replace("", step(caret(), -1, key.ctrl), caret());
        else replace("", caret(), step(caret(), 1, key.ctrl));
        return;
    }
    if (key.ctrl) {
      switch (key.key.toLowerCase()) {
        case "a":
          selectAll();
          break;
        case "c":
        case "x":
          if (props.secret) return;
          if (selected) {
            copyText(props.value().slice(begin(), end()));
            if (key.key.toLowerCase() === "x") replace("");
          }
          break;
        case "v":
          pasteText((text) => {
            if (active() && text) replace(text.replace(/[\r\n\t]+/g, " ").replace(/[\x00-\x1f\x7f]/g, ""));
          });
          break;
      }
      return;
    }
    if (key.text && !/[\x00-\x1f\x7f]/.test(key.text)) replace(key.text);
  });
  let pointer = 0;
  let dragWidth = 0;
  function nearest(x: number, scrolled = true) {
    const target = scrolled ? x + Math.max(0, caretEdge() - dragWidth) : x;
    let prev = 0;
    for (const part of boundaries.segment(props.value())) {
      const next = measure(props.value().slice(0, part.index + part.segment.length));
      if (target < (prev + next) / 2) return part.index;
      prev = next;
    }
    return props.value().length;
  }
  function click() {
    const time = Date.now();
    if (lastClick && time - lastClick.time <= 400 && Math.abs(lastClick.x - pointer) <= 5) {
      lastClick = undefined;
      selectAll();
    } else lastClick = { time, x: pointer };
  }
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
      accessibility={() => ({ role: "textbox", label: props.label, value: props.secret ? "" : props.value() })}
      onClick={() => focus(id)}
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
            if (wasActive || !props.selectAll) move(nearest(x, wasActive));
          },
          move: (dx) => {
            if (Math.abs(dx) > 5) lastClick = undefined;
            move(nearest(pointer + dx), true);
          },
        }}
      >
        {() =>
          !props.value() &&
          !active() && (
            <view class="absolute w-full text-muted text-[14px] truncate" style={enter(0, 0, 1, 140)}>
              {props.placeholder ?? props.label}
            </view>
          )
        }
        <view class="shrink-0 items-center" style={() => ({ minWidth: "100%", width: active() ? caretEdge() : 0 })}>
          {() =>
            active() && (
              <view
                class="absolute h-[19px] rounded-[3px]"
                style={() => ({
                  opacity: lit() ? 1 : 0,
                  settle: "follow",
                  x: before(),
                  width: Math.max(1.5, after() - before()),
                  background: anchor() === caret() ? colors.text : colors.selected,
                })}
              />
            )
          }
          <view class="text-text shrink-0" style={font}>
            {() => shown(props.value())}
          </view>
        </view>
      </view>
      {props.trailing}
    </view>
  ) as AdlerNode;
  createEffect(() => {
    if (!active()) return;
    focusNode(field);
    setFieldSubmits(!!props.onSubmit);
    onCleanup(() => {
      blurNode(field);
      setFieldSubmits(false);
    });
  });
  return field;
}
