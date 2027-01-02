import { copyText, createMemo, createResource, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import {
  colors,
  createSelection,
  enter,
  frameRadius,
  List,
  Loading,
  notify,
  Panel,
  panelInset,
  t,
  TextField,
} from "@lantharos/kontur";
import { readFont, type FontFile, type Item } from "../commands.ts";
import { Problem } from "../shell/problem.tsx";
import { Stage } from "../shell/stage.tsx";
import { characters, first, hex, sampleOf } from "./characters.ts";
import { FontDock } from "./dock.tsx";
import { createFont, type OpenFont } from "./face.ts";

const MARGIN = 22;
const CELL = 52;
/** How wide the window has to be for a character to be shown large. */
const ROOMY = 560;
/** How much of its panel a large character takes. */
const LARGE = 0.72;

const [shown, show] = createSignal<OpenFont | null>(null);
/** The font that's open, once it was read. */
export const font = shown;

/** One character, as large as there is room. */
function Letter({ font, character }: { font: OpenFont; character: Accessor<string> }) {
  const [room, measure] = createSignal(0);
  return (
    <view
      class="shrink-0 items-center justify-center overflow-hidden"
      style={{
        width: "40%",
        radius: frameRadius,
        background: colors.accent,
        color: colors.accentText,
        boxShadow: { y: 2, blur: 13, color: "#00000018" },
      }}
      accessibility={{ hidden: true }}
      onLayout={(width, height) => measure(Math.min(width, height))}
    >
      <view
        class="shrink-0"
        style={() => ({ fontFamily: font.family(), fontSize: Math.max(1, Math.round(room() * LARGE)), lineHeight: 1 })}
      >
        {() => font.family() && character()}
      </view>
    </view>
  );
}

/** Something to read in the font. A click lets another text be written. */
function Sample({ font, size }: { font: OpenFont; size: Accessor<number> }) {
  const suggested = createMemo(() => sampleOf(font.face().characters, font.face().sample));
  const [written, write] = createSignal<string | null>(null);
  const [writing, ask] = createSignal(false);
  const text = () => written() ?? suggested();
  return (
    <view class="flex-col gap-3" style={{ padding: [16, MARGIN - 10, 18, MARGIN - 10] }}>
      {() =>
        writing() && (
          <TextField
            autoFocus
            selectAll
            label={t("magpie-font-sample")}
            value={text}
            onChange={write}
            onSubmit={() => ask(false)}
            onCancel={() => ask(false)}
          />
        )
      }
      <view
        class="rounded-row px-2.5 py-1.5 hover:bg-hover"
        style={() => ({ fontFamily: font.family(), fontSize: size(), lineHeight: 1, minHeight: size() + 12 })}
        accessibility={{ role: "button", label: t("magpie-font-sample") }}
        onClick={() => ask(true)}
      >
        {() => font.family() && text()}
      </view>
    </view>
  );
}

function copy(character: string) {
  copyText(character);
  notify(t("magpie-font-copied", { character }));
}

/** A sample of the font above every character it has. */
function Characters({ font, size, point }: { font: OpenFont; size: Accessor<number>; point: (character: string) => void }) {
  const all = createMemo(() => characters(font.face().characters));
  const selection = createSelection(all, (character) => character, { multiple: false });
  return (
    <List
      main
      label={t("magpie-font-characters")}
      items={all}
      selection={selection}
      margin={MARGIN}
      columns={(width) => Math.max(1, Math.floor(width / CELL))}
      rowHeight={CELL}
      lead={<Sample font={font} size={size} />}
      name={hex}
      openOnClick
      onOpen={copy}
      location={() => font.face()}
    >
      {(character) => (
        <view
          class="size-full items-center justify-center rounded-row hover:bg-hover"
          style={() => ({ fontFamily: font.family(), fontSize: 25, lineHeight: 1 })}
          onHover={(over) => over && point(untrack(character))}
        >
          {() => font.family() && character()}
        </view>
      )}
    </List>
  );
}

function Shown({ item, file }: { item: Item; file: FontFile }) {
  const font = untrack(() => createFont(item, file));
  show(() => font);
  onCleanup(() => show(null));
  const [size, resize] = createSignal(44);
  const [character, point] = createSignal(untrack(() => first(font.face().characters)));
  const [wide, measure] = createSignal(0);
  return (
    <view class="grow flex-col min-h-0">
      <view
        class="grow min-h-0 gap-2"
        style={{ margin: [0, panelInset, 0, panelInset] }}
        onLayout={(width) => measure(width)}
      >
        {() => wide() >= ROOMY && <Letter font={font} character={character} />}
        <Panel margin={[0, 0, 0, 0]}>
          <Characters font={font} size={size} point={point} />
        </Panel>
      </view>
      <FontDock font={font} size={size} resize={resize} />
    </view>
  );
}

/** The font that's open. */
export function FontView({ item }: { item: Accessor<Item> }) {
  const version = createMemo(() => `${item().modified} ${item().path}`);
  const file = createResource(version, () => {
    const opened = untrack(item);
    return readFont(opened.path).then(
      (file) => ({ item: opened, file, problem: null }),
      (problem: Error) => ({ item: opened, file: null, problem: problem.message }),
    );
  });
  return (
    <view class="grow flex-col min-h-0" style={enter(0, 0, 0.985, 180)}>
      {() => {
        const read = file();
        if (read?.file) return <Shown item={read.item} file={read.file} />;
        return (
          <Stage docked={() => false}>
            {read ? (
              <Problem item={read.item} title={t("magpie-font-cant-show", { name: read.item.name })} detail={read.problem!} />
            ) : (
              <Loading label={untrack(item).name} />
            )}
          </Stage>
        );
      }}
    </view>
  );
}
