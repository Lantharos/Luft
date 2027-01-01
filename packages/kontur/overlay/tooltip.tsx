import { after, createSignal, onCleanup, type Accessor } from "@lantharos/adler";
import { enter } from "../theme/motion.ts";

const WAIT = 600;

/** Names something under the pointer after a moment. Give its view `hover` and put `tooltip` inside it. */
export function createTooltip(label: string | Accessor<string>) {
  const [visible, show] = createSignal(false);
  let cancel: (() => void) | undefined;
  function hover(inside: boolean) {
    cancel?.();
    show(false);
    if (inside) cancel = after(WAIT, () => show(true));
  }
  onCleanup(() => cancel?.());
  const tooltip = () =>
    visible() && (
      <popup
        grab={false}
        side="bottom"
        gap={7}
        style={enter(0, -3, 0.98, 150)}
        class="rounded-row px-3 py-2 text-caption bg-popup text-text"
      >
        {label}
      </popup>
    );
  return { hover, tooltip };
}
