import { createEffect, createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";
import {
  Attached,
  attachedGap,
  beside,
  Button,
  colors,
  createScroller,
  Icon,
  IconButton,
  localized,
  notifyError,
  picked as pickedColor,
  type Placed,
  Scrollbar,
  Spinner,
  t,
} from "@lantharos/kontur";
import { askDeleteSnapshot, askFork, askRestore } from "../dialogs/ask.tsx";
import { pictureOf } from "../state/machines.ts";
import { open } from "../state/open.ts";
import { ask } from "../state/request.ts";
import type { Snapshot } from "../types.ts";

const WIDTH = 132;
const SCREEN = 74;
const PADDING = 6;
const GAP = 4;
const STEP = WIDTH + GAP;
const CONTROLS = 412;

const shape = { width: WIDTH, padding: [PADDING, PADDING, PADDING, PADDING] as [number, number, number, number] };

/** A snapshot is called after when it was taken. */
const moment = localized(
  (formats) => new Intl.DateTimeFormat(formats, { weekday: "short", hour: "numeric", minute: "numeric" }),
);

export const snapshotKey = (machine: string, snapshot: string) => `${machine}/${snapshot}`;

interface FrameProps {
  name: string;
  picture: () => string | undefined;
  selected: Accessor<boolean>;
  onClick: () => void;
  onFocus?: () => void;
}

const Frame = ({ name, picture, selected, onClick, onFocus }: FrameProps) => (
  <view
    class="flex-col shrink-0 rounded-row gap-1.5"
    style={() => ({
      ...shape,
      background: selected() ? pickedColor() : undefined,
      hover: selected() ? undefined : { background: colors.hover },
    })}
    accessibility={() => ({ role: "radio", label: name, checked: selected() })}
    onClick={onClick}
    onFocus={(focused) => focused && onFocus?.()}
  >
    <view class="rounded-small overflow-hidden" style={{ height: SCREEN, background: "#000000" }}>
      {() => picture() && <image class="size-full" src={picture()!} fit="cover" />}
    </view>
    <view class="text-caption font-medium truncate text-center">{name}</view>
  </view>
);

function TakeSnapshot() {
  const [taking, take] = createSignal(false);
  const run = () => {
    if (taking()) return;
    take(true);
    ask("snapshot", { id: open()!.id, name: moment().format(Date.now()) })
      .catch(notifyError)
      .finally(() => take(false));
  };
  return (
    <view
      class="flex-col shrink-0 rounded-row gap-1.5"
      style={() => ({ ...shape, hover: taking() ? undefined : { background: colors.hover } })}
      accessibility={() => ({ role: "button", label: t("terrarium-snapshot"), disabled: taking() })}
      onClick={run}
    >
      <view class="rounded-small items-center justify-center bg-control" style={{ height: SCREEN }}>
        {() => (taking() ? <Spinner size={22} /> : <Icon name="camera" size={22} />)}
      </view>
      <view class="text-caption font-medium truncate text-center">{t("terrarium-snapshot")}</view>
    </view>
  );
}

interface ControlsProps {
  snapshot: Snapshot;
  piece: () => Placed;
  room: () => number;
  done: () => void;
}

const Controls = ({ snapshot, piece, room, done }: ControlsProps) => (
  <view class="absolute" style={{ inset: [null, 0, SCREEN + PADDING * 2 + 24 + attachedGap, 0] }}>
    <Attached above piece={piece} controls={() => beside(piece(), CONTROLS, room())}>
      <view class="items-center gap-2 p-2.5">
        <Button primary label={t("terrarium-restore")} onClick={() => askRestore(open()!, snapshot, done)} />
        <Button label={t("terrarium-snapshot-fork")} onClick={() => askFork(open()!, snapshot)} />
        <view class="grow" />
        <IconButton
          icon="trash-2"
          label={t("terrarium-delete-snapshot")}
          onClick={() => askDeleteSnapshot(open()!, snapshot, done)}
        />
      </view>
    </Attached>
  </view>
);

/** What a machine was, from its first snapshot up to now. The screen above shows the picked one. */
export function Snapshots({ picked, pick }: { picked: Accessor<string | null>; pick: (id: string | null) => void }) {
  const key = createMemo(() => JSON.stringify(open()?.snapshots ?? []));
  const snapshots = createMemo(() => JSON.parse(key()) as Snapshot[]);
  const at = createMemo(() => snapshots().findIndex(({ id }) => id === picked()));
  const [near, approach] = createSignal(false);
  const scroller = createScroller(() => (snapshots().length + 2) * STEP - GAP);
  const { offset, visible, to } = scroller;
  const left = () => at() * STEP - offset();
  const inView = createMemo(() => at() >= 0 && left() > -PADDING && left() + WIDTH < visible() + PADDING);
  const piece = () => ({ left: left(), width: WIDTH });
  createEffect(() => {
    if (visible()) {
      const count = snapshots().length;
      untrack(() => to(count * STEP));
    }
  });
  createEffect(() => {
    const index = at();
    if (index >= 0) untrack(() => scroller.reveal(index * STEP, index * STEP + WIDTH));
  });
  const state = createMemo(() => open()?.state ?? "off");
  return (
    <view class="shrink-0 flex-col" style={{ padding: [attachedGap, 0, 0, 0] }} onHover={approach}>
      {() => {
        const snapshot = snapshots()[at()];
        return snapshot && inView() && <Controls snapshot={snapshot} piece={piece} room={visible} done={() => pick(null)} />;
      }}
      <view
        class="overflow-hidden min-w-0"
        sideways
        smoothScroll
        onScroll={(_, sideways) => scroller.by(sideways)}
        onLayout={(width) => scroller.port.onLayout(width, width)}
      >
        <view class="shrink-0" style={() => ({ gap: GAP, x: -offset(), settle: "follow" })} focusGroup>
          {() =>
            snapshots().map(({ id, name }, index) => (
              <Frame
                name={name}
                picture={() => `frame:snapshot:${snapshotKey(open()?.id ?? "", id)}`}
                selected={() => picked() === id}
                onClick={() => pick(id)}
                onFocus={() => scroller.reveal(index * STEP, index * STEP + WIDTH)}
              />
            ))
          }
          <Frame
            name={t("terrarium-now")}
            picture={() => (state() === "off" ? undefined : pictureOf(open()?.id ?? ""))}
            selected={() => at() === -1}
            onClick={() => pick(null)}
          />
          <TakeSnapshot />
        </view>
      </view>
      <Scrollbar scroller={scroller} near={near} sideways />
    </view>
  );
}
