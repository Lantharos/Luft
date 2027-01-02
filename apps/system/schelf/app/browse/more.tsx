import { createEffect, createSignal, untrack, type Accessor, type Child } from "@lantharos/adler";

/** How far before the end of a page the rest of it is fetched. */
const AHEAD = 700;

interface EndlessProps {
  /** Whether there’s more to fetch, and nothing on its way. */
  ready: Accessor<boolean>;
  load: () => void;
  children: Child;
}

/** Fetches more as the end of it comes near. */
export function Endless({ ready, load, children }: EndlessProps) {
  const [near, approach] = createSignal(false);
  createEffect(() => {
    if (near() && ready()) untrack(load);
  });
  return (
    <view class="flex-col grow">
      <view class="absolute" style={{ inset: [null, 0, 0, 0], height: AHEAD }} onVisibility={approach} />
      {children}
    </view>
  );
}
