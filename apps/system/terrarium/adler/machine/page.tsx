import { frameRadius, panelInset } from "@luft/kontur";
import { createMemo, createSignal } from "@lantharos/adler";
import { screenId } from "../home/tile.tsx";
import { ScreenPicture } from "../home/picture.tsx";
import { inside, open, setInside, showsSnapshots } from "../state.ts";
import { Snapshots } from "./snapshots.tsx";

/** A machine’s screen, filling the window. */
export function MachinePage() {
  const [picked, pick] = createSignal<string | null>(null);
  const shown = createMemo(() => {
    const machine = open();
    const snapshot = showsSnapshots() && machine?.snapshots.find(({ id }) => id === picked());
    return machine && (snapshot ? { ...machine, state: "running" as const, picture: snapshot.picture } : machine);
  });
  const [room, resize] = createSignal({ width: 0, height: 0 });
  let shape = 1.9;
  /** As wide as the window, and smaller all around while the snapshots are open, so the machine keeps its size. */
  const width = createMemo(() => {
    const { width, height } = room();
    if (!showsSnapshots()) shape = width / height;
    return Math.min(width, height * shape);
  });
  return (
    <view class="grow min-w-0 flex-col" style={{ padding: [0, panelInset, panelInset, panelInset] }}>
      <view class="grow min-h-0 justify-center" onLayout={(width, height) => resize({ width, height })}>
        <view
          class="h-full overflow-hidden"
          style={() => ({ width: width(), radius: frameRadius, layoutId: screenId(open()!.id) })}
          onClick={() => setInside(!inside() && !showsSnapshots())}
        >
          {() => shown() && <ScreenPicture machine={shown()!} />}
        </view>
      </view>
      {() => showsSnapshots() && <Snapshots picked={picked} pick={pick} />}
    </view>
  );
}
