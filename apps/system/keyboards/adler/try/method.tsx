import { createMemo, createSignal, untrack, type Key } from "@lantharos/adler";
import { colors, enter, t } from "@lantharos/kontur";
import type { MethodEditor } from "../method/editor.ts";
import { ask } from "../state/request.ts";
import { createField, TryField } from "./field.tsx";
import { createQueue } from "./queue.ts";

/** What an input method made of a key. */
interface Typed {
  handled: boolean;
  commit: string;
  preedit: string;
  candidates: string[];
  selected: number;
  first: number;
  total: number;
}

const COMPOSE = "Multi_key";
/** The keys it may want while something is being typed, by what it calls them. */
const KEYS: Record<string, string> = {
  BackSpace: "BackSpace",
  Return: "Return",
  Escape: "Escape",
  Up: "Up",
  Down: "Down",
  Left: "Left",
  Right: "Right",
  Prior: "Page_Up",
  Next: "Page_Down",
  Multi_key: COMPOSE,
};
/** The keysyms Keyboards gives the dead keys people make, which type nothing on their own. */
const OWN_DEAD_KEY = /^[\uec40-\uecff]$/;
const NARROWEST = 120;

function Choices({ typed, pick }: { typed: Typed; pick: (index: number) => void }) {
  const { candidates, selected, first, total } = typed;
  return (
    <view
      class="absolute p-1 gap-0.5 items-center rounded-group bg-popup"
      style={{
        inset: [null, null, 34, -12],
        minWidth: NARROWEST,
        borderWidth: 1,
        borderColor: colors.line,
        boxShadow: { y: 6, blur: 20, color: "#00000040" },
      }}
      accessibility={{ role: "list", label: t("keyboards-try-candidates") }}
    >
      {candidates.map((candidate, index) => (
        <view
          class="shrink-0 h-9 items-center gap-2 px-3 rounded-row"
          style={{
            background: index === selected ? colors.controlHover : undefined,
            hover: { background: colors.hover },
          }}
          focusable={false}
          accessibility={{ role: "listitem", label: candidate, checked: index === selected }}
          onClick={() => pick(index)}
        >
          <view class="text-caption text-muted">{index + 1}</view>
          <view class="text-label">{candidate}</view>
        </view>
      ))}
      {total > candidates.length && (
        <view class="shrink-0 text-caption text-muted px-2">
          {t("keyboards-try-candidates-page", { first: first + 1, last: first + candidates.length, total })}
        </view>
      )}
    </view>
  );
}

/** Types with the input method as it is now. */
export function TryMethod({ editor }: { editor: MethodEditor }) {
  const field = createField();
  const queue = createQueue();
  const [typed, set] = createSignal<Typed | null>(null);
  const composing = createMemo(() => !!typed()?.preedit || !!typed()?.candidates.length);
  const choosing = createMemo(() => !!typed()?.candidates.length);

  function show(next: Typed) {
    set(next);
    field.write(next.commit, next.preedit);
  }
  async function type(key: Key, text: string | undefined) {
    const keysym = text ? undefined : KEYS[key.key];
    if (!text && (!keysym || (!untrack(composing) && keysym !== COMPOSE))) return field.perform(key);
    const next = await ask<Typed>("typing", "press", { keysym, text, before: field.before() });
    show(next);
    if (next.handled) return;
    if (text) field.write(text, next.preedit);
    else field.perform(key);
  }
  function press(key: Key): boolean {
    if (key.ctrl || key.logo || key.alt) return false;
    const text = key.text && [...key.text].length === 1 && !/[\x00-\x1f\x7f]/.test(key.text) ? key.text : undefined;
    if (!text && !(key.key in KEYS) && !queue.busy()) return false;
    if (!text && !composing() && !queue.busy() && key.key !== COMPOSE) return false;
    if (text && OWN_DEAD_KEY.test(text)) return true;
    queue.add(() => type(key, text));
    return true;
  }
  function settle() {
    set(null);
    field.editor.endComposing();
    editor.reload();
  }
  return (
    <TryField
      field={field}
      label={t("keyboards-try-method-placeholder")}
      rows={2}
      onKey={press}
      onFocus={settle}
      onAbandon={settle}
      over={() =>
        choosing() && (
          <view class="absolute" style={{ inset: [0, null, 0, 0], ...enter(0, 4, 1, 140) }}>
            {() => {
              const now = typed();
              return (
                now && (
                  <Choices
                    typed={now}
                    pick={(index) => queue.add(async () => show(await ask<Typed>("typing", "pick", { index })))}
                  />
                )
              );
            }}
          </view>
        )
      }
    />
  );
}
