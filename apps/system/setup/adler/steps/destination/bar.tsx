import { createMemo, createSignal, untrack, type Child } from "@lantharos/adler";
import { bytes, colors, t } from "@lantharos/kontur";
import { fit } from "../../../../disks/adler/map/fit.ts";
import type { Drive } from "../../commands.ts";
import { chosenSpace, drive, freeOn, luft, pickSpot, resize, stuck, way } from "../../state/destination.ts";
import { Free, HEIGHT, Luft, Taken, Windows } from "./pieces.tsx";

const GAP = 6;
const NARROWEST = 34;

type Width = () => number;

/** Windows and Luft, and the grip between them that shares out the space. */
function Shared({ width }: { width: Width }) {
  const windows = drive()!.windows!;
  const room = () => width() - GAP;
  const kept = () => windows.size - luft();
  const edge = () => Math.round((room() * kept()) / windows.size);
  let held = 0;
  return (
    <>
      <Windows windows={windows} size={kept} width={edge} />
      <Luft size={luft} />
      <view
        class="absolute items-center justify-center"
        style={() => ({ inset: [0, null, null, 0], x: edge() + GAP / 2 - 12, width: 24, height: HEIGHT })}
        accessibility={() => ({ role: "slider", label: t("setup-destination-share"), value: bytes(luft()) })}
        onClick={() => {}}
        onDrag={{
          start: () => {
            held = untrack(luft);
          },
          move: (x) => resize(held - (x / untrack(room)) * windows.size),
          end: () => {},
        }}
      >
        <view
          class="w-[7px] h-11 rounded-full"
          style={{ background: colors.text, borderWidth: 1, borderColor: colors.surface }}
        />
      </view>
    </>
  );
}

/** Windows as it is, beside the room Meet Luft made. */
function Room({ width }: { width: Width }) {
  const { windows } = drive()!;
  if (!windows) return <Luft size={luft} />;
  const edge = () => Math.round(((width() - GAP) * windows.size) / (windows.size + luft()));
  return (
    <>
      <Windows windows={windows} size={() => windows.size} width={edge} />
      <Luft size={luft} />
    </>
  );
}

interface Piece {
  offset: number;
  size: number;
  free: boolean;
}

/** A drive’s free spaces, and what lies between them. */
function spaces(drive: Drive): Piece[] {
  const free = freeOn(drive).toSorted((a, b) => a.offset - b.offset);
  const ends = [0, ...free.map(({ offset, size }) => offset + size)];
  const starts = [...free.map(({ offset }) => offset), drive.size];
  return ends
    .flatMap((end, index) => [
      { offset: end, size: starts[index]! - end, free: false },
      ...(free[index] ? [{ ...free[index], free: true }] : []),
    ])
    .filter(({ size, free }) => free || size > drive.size / 200);
}

/** The whole drive, with Luft in the free space that’s picked. */
function Spaces({ width }: { width: Width }) {
  const pieces = spaces(drive()!);
  const { windows } = drive()!;
  const sizes = pieces.map(({ size }) => size);
  const places = createMemo(() => fit(sizes, width(), GAP, NARROWEST).placed);
  const holdsWindows = ({ offset, size }: Piece) =>
    windows && windows.offset >= offset && windows.offset < offset + size;
  return pieces.map((piece, index) => {
    const across = () => places()[index]!.width;
    if (!piece.free)
      return holdsWindows(piece) ? (
        <Windows windows={windows!} size={() => windows!.size} width={across} />
      ) : (
        <Taken size={piece.size} width={across} />
      );
    return () =>
      chosenSpace()?.offset === piece.offset ? (
        <Luft size={() => piece.size} width={across} />
      ) : (
        <Free size={piece.size} width={across} onClick={() => pickSpot(piece.offset)} />
      );
  });
}

/** The picked drive from end to end, and who gets how much of it. */
export function Bar() {
  const [width, measure] = createSignal(0);
  const ready = createMemo(() => width() > 0);
  const view = (): Child => {
    const onto = drive()!;
    switch (way()) {
      case "beside":
        return stuck(onto) ? <Windows windows={onto.windows!} size={() => onto.windows!.size} /> : <Shared width={width} />;
      case "room":
        return <Room width={width} />;
      case "free":
        return <Spaces width={width} />;
      default:
        return <Luft size={luft} />;
    }
  };
  return (
    <view class="w-full" style={{ gap: GAP, height: HEIGHT }} onLayout={measure}>
      {() => ready() && view()}
    </view>
  );
}
