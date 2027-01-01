import { createMemo, type Accessor } from "@lantharos/adler";
import {
  Attached,
  attachedGap,
  beside,
  Button,
  colors,
  Icon,
  IconButton,
  picked as pickedColor,
  t,
  type Placed,
} from "@luft/kontur";
import { askName, askRestore } from "../dialogs/ask.tsx";
import { change, open, takeSnapshot } from "../state.ts";
import type { Snapshot } from "../types.ts";

const WIDTH = 132;
const SCREEN = 74;
const PADDING = 6;
const GAP = 4;
const CONTROLS = 412;

const shape = { width: WIDTH, padding: [PADDING, PADDING, PADDING, PADDING] as [number, number, number, number] };

interface FrameProps {
  name: string;
  picture: string;
  selected: Accessor<boolean>;
  onClick: () => void;
}

const Frame = ({ name, picture, selected, onClick }: FrameProps) => (
  <view
    class="flex-col shrink-0 rounded-row gap-1.5"
    style={() => ({
      ...shape,
      background: selected() ? pickedColor() : undefined,
      hover: selected() ? undefined : { background: colors.hover },
    })}
    accessibility={() => ({ role: "radio", label: name, checked: selected() })}
    onClick={onClick}
  >
    <view class="rounded-small overflow-hidden" style={{ height: SCREEN, background: "#000000" }}>
      {picture && <image class="size-full" src={picture} fit="cover" />}
    </view>
    <view class="text-caption font-medium truncate text-center">{name}</view>
  </view>
);

const TakeSnapshot = ({ onClick }: { onClick: () => void }) => (
  <view
    class="flex-col shrink-0 rounded-row gap-1.5"
    style={() => ({ ...shape, hover: { background: colors.hover } })}
    accessibility={{ role: "button", label: t("terrarium-snapshot") }}
    onClick={onClick}
  >
    <view class="rounded-small items-center justify-center bg-control" style={{ height: SCREEN }}>
      <Icon name="camera" size={22} />
    </view>
    <view class="text-caption font-medium truncate text-center">{t("terrarium-snapshot")}</view>
  </view>
);

interface ControlsProps {
  snapshot: Snapshot;
  piece: () => Placed;
  done: () => void;
}

function Controls({ snapshot, piece, done }: ControlsProps) {
  const machine = open()!;
  return (
    <view class="absolute" style={{ inset: [null, 0, SCREEN + PADDING * 2 + 24 + attachedGap, 0] }}>
      <Attached above piece={piece} controls={() => beside(piece(), CONTROLS, 1000)}>
        <view class="items-center gap-2 p-2.5">
          <Button primary label={t("terrarium-restore")} onClick={() => askRestore(machine, snapshot, done)} />
          <Button label={t("terrarium-snapshot-fork")} onClick={() => askName(machine, "fork")} />
          <view class="grow" />
          <IconButton
            icon="trash-2"
            label={t("terrarium-delete-snapshot")}
            onClick={() => {
              change(machine.id, { snapshots: machine.snapshots.filter(({ id }) => id !== snapshot.id) });
              done();
            }}
          />
        </view>
      </Attached>
    </view>
  );
}

/** What a machine was, from its first snapshot up to now. The screen above shows the picked one. */
export function Snapshots({ picked, pick }: { picked: Accessor<string | null>; pick: (id: string | null) => void }) {
  const machine = () => open()!;
  const at = createMemo(() => machine().snapshots.findIndex(({ id }) => id === picked()));
  const piece = () => ({ left: at() * (WIDTH + GAP), width: WIDTH });
  return (
    <view class="shrink-0" style={{ padding: [attachedGap, 0, 0, 0] }}>
      <view class="grow min-w-0" style={{ gap: GAP }} focusGroup>
        {() => {
          const snapshot = machine().snapshots[at()];
          return snapshot && <Controls snapshot={snapshot} piece={piece} done={() => pick(null)} />;
        }}
        {() =>
          machine().snapshots.map(({ id, name, picture }) => (
            <Frame name={name} picture={picture} selected={() => picked() === id} onClick={() => pick(id)} />
          ))
        }
        {() => (
          <Frame
            name={t("terrarium-now")}
            picture={machine().picture}
            selected={() => at() === -1}
            onClick={() => pick(null)}
          />
        )}
        <TakeSnapshot onClick={() => takeSnapshot(machine(), t("terrarium-snapshot-name"))} />
      </view>
    </view>
  );
}
