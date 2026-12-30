import { after, createSignal, For, motion, untrack, type Accessor, type Child } from "@lantharos/adler";

const LEAVING = 145;

interface Opened {
  key: number;
  content: (close: () => void) => Child;
  close: () => void;
  leaving: Accessor<boolean>;
}

const [opened, setOpened] = createSignal<readonly Opened[]>([]);
let last = 0;

/** Opens a dialog above any that are open already, and returns what closes it. */
export function openDialog(content: Opened["content"]) {
  const key = ++last;
  const [leaving, leave] = createSignal(false);
  const remove = () => setOpened((all) => all.filter((dialog) => dialog.key !== key));
  const close = () => {
    if (untrack(leaving)) return;
    leave(true);
    if (motion() === "off") remove();
    else after(LEAVING, remove);
  };
  setOpened((all) => [...all, { key, content, close, leaving }]);
  return close;
}

export function closeDialogs() {
  for (const { close } of untrack(opened)) close();
}

/** Where a window shows its dialogs. */
export function Dialogs() {
  return (
    <For each={opened} by={({ key }) => key}>
      {(dialog) => {
        const { content, close, leaving } = untrack(dialog);
        return (
          <view
            class="absolute inset-0"
            style={() => ({
              opacity: leaving() ? 0 : 1,
              scale: leaving() && motion() === "full" ? 0.98 : 1,
              settle: "smooth",
              settleDuration: LEAVING,
            })}
          >
            {untrack(() => content(close))}
            {() => leaving() && <view class="absolute inset-0" onClick={() => {}} />}
          </view>
        );
      }}
    </For>
  );
}
