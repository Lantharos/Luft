import { createEffect, createMemo, createSignal } from "@lantharos/adler";
import { colors, frameRadius, Icon, panelInset, Spinner, squeeze, t } from "@lantharos/kontur";
import { lookAt, looked as whole, screen } from "../commands.ts";
import { screenId } from "../home/tile.tsx";
import { ScreenPicture } from "../home/picture.tsx";
import { isOn, isResting } from "../state/machines.ts";
import { isWaking, open, setInside, showsSnapshots, start } from "../state/open.ts";
import { Pointer } from "./pointer.tsx";
import { snapshotKey, Snapshots } from "./snapshots.tsx";

/** Over a machine that isn’t going: what it’s doing, or the button that starts it. */
function Veil() {
  const state = createMemo(() => open()?.state);
  const busy = createMemo(() => {
    const machine = open();
    return !!machine && (isWaking(machine) || machine.state === "saving");
  });
  const still = () => state() === "paused" || isResting(state() ?? "running");
  return () => {
    if (!busy() && !still()) return;
    const label = t(state() === "off" ? "terrarium-start" : state() === "paused" ? "terrarium-resume" : "terrarium-wake");
    return (
      <view
        class="absolute inset-0 items-center justify-center"
        style={{ background: isOn(state()!) ? "#000000a0" : undefined }}
        onClick={() => {}}
      >
        <view
          class="size-16 items-center justify-center rounded-full bg-popup"
          style={() => ({ pressed: busy() ? undefined : squeeze() })}
          accessibility={() => ({ role: "button", label, disabled: busy() })}
          onClick={() => !busy() && void start(open()!)}
        >
          {busy() ? <Spinner size={22} color={colors.text} /> : <Icon name="play" size={24} />}
        </view>
      </view>
    );
  };
}

/** What the machine shows, which takes the keyboard and pointer when it’s pressed. */
function Live() {
  const on = createMemo(() => isOn(open()?.state ?? "off"));
  const waiting = createMemo(() => (screen() ? undefined : open()?.id));
  return (
    <>
      {() => waiting() && <ScreenPicture id={waiting()!} />}
      {() =>
        on() && (
          <view class="absolute inset-0" style={() => ({ background: screen() ? "#000000" : undefined })}>
            <screen class="size-full" source={0} fits={() => !showsSnapshots()} onHold={setInside} />
            <Pointer />
          </view>
        )
      }
      <Veil />
    </>
  );
}

/** A machine’s screen, filling the window. */
export function MachinePage() {
  const [picked, pick] = createSignal<string | null>(null);
  let last: string | undefined;
  /** The last one while the page leaves, so its picture finds the way back to its tile. */
  const id = createMemo(() => (last = open()?.id ?? last));
  const looked = createMemo(() => {
    const machine = showsSnapshots() ? open() : null;
    return machine?.snapshots.find((snapshot) => snapshot.id === picked())?.id;
  });
  createEffect(() => {
    const snapshot = looked();
    void lookAt(snapshot ? { machine: id()!, snapshot } : null);
  });
  const strip = createMemo(() => showsSnapshots() && !!open());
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
          style={() => ({ width: width(), radius: frameRadius, layoutId: id() && screenId(id()!) })}
        >
          <Live />
          {() =>
            looked() && (
              <view class="absolute inset-0" style={{ background: "#000000" }} onClick={() => {}}>
                <image
                  class="size-full"
                  src={() => `frame:${whole()?.snapshot === looked() ? "looked" : "snapshot"}:${snapshotKey(id()!, looked()!)}`}
                  fit="contain"
                />
              </view>
            )
          }
        </view>
      </view>
      {() => strip() && <Snapshots picked={picked} pick={pick} />}
    </view>
  );
}
