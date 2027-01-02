import { createSignal, untrack } from "@lantharos/adler";
import { press, t, TextField } from "@lantharos/kontur";
import type { Reader } from "./reader.ts";

const WIDE = 84;

/** The page in sight. A click takes the number of another one. */
export function PageNumber({ reader: { page, count, goTo } }: { reader: Reader }) {
  const [asking, ask] = createSignal(false);
  const [number, write] = createSignal("");
  function go() {
    const wanted = Number.parseInt(number(), 10);
    if (wanted) goTo(wanted - 1);
    ask(false);
  }
  return () =>
    asking() ? (
      <view class="items-center" style={{ width: WIDE }}>
        <TextField
          compact
          autoFocus
          selectAll
          label={t("magpie-document-go")}
          value={number}
          onChange={write}
          onSubmit={go}
          onCancel={() => ask(false)}
        />
      </view>
    ) : (
      <view
        class="h-[33px] items-center justify-center rounded-full text-body font-medium tabular-nums px-2.5 hover:bg-hover"
        style={{ minWidth: WIDE, pressed: press(0.96) }}
        accessibility={() => ({ role: "button", label: t("magpie-document-go"), value: String(page() + 1) })}
        onClick={() => {
          write(String(untrack(page) + 1));
          ask(true);
        }}
      >
        {() => t("magpie-document-position", { page: page() + 1, count })}
      </view>
    );
}
