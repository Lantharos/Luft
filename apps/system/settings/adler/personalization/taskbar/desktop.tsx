import { createMemo, createSignal, type Child } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import { colors, Icon, type IconName } from "@lantharos/kontur";
import {
  BUILT_IN_ELEMENTS,
  EDGES,
  completeArrangement,
  parseArrangement,
  isVerticalEdge,
  mainEdge,
  presentIn,
  type Layout,
  type Bars,
  type StoredArrangement,
} from "@luft/taskbar";
import { read } from "../../shared/controls";
import { extensions } from "../../shared/extensions";
import { Backdrop } from "../wallpaper/current";
import { Targets, type Editor } from "./arrange";
import { paint, scene } from "./scene";

export const arrangement = () =>
  completeArrangement(parseArrangement(read<StoredArrangement>("luft.taskbar-arrangement")), BUILT_IN_ELEMENTS);

/** Whether an element is on the taskbar now. What an extension puts there is gone while it doesn’t run. */
export const present = (element: string) =>
  element === "gust"
    ? read<boolean>("luft.taskbar-gust-button")
    : BUILT_IN_ELEMENTS.includes(element) ||
      !!extensions()?.some(({ id, state }) => state === "running" && element.startsWith(id + "/"));

/** The arrangement without what isn’t there now, for counting and drawing. */
export const visible = () => presentIn(arrangement(), present);

export const bars = () =>
  Object.fromEntries(
    EDGES.map((edge) => [
      edge,
      {
        shape: read(edge + ".shape"),
        look: read(edge + ".look"),
        size: read(edge + ".size"),
        autoHide: read(edge + ".auto-hide"),
      },
    ]),
  ) as Bars;
/** The desktop with its taskbars on it, which an editor can move around. */
export function Desktop({ children, editor }: { editor?: Editor; children?: Child }) {
  const shown = createMemo(() => read<boolean>("luft.taskbar-shown"));
  return (
    <view class="relative grow w-full items-center justify-center bg-raised rounded-group overflow-hidden">
      <Backdrop />
      {children}
      {() => (shown() ? <Taskbars editor={editor} /> : <Corner />)}
    </view>
  );
}

const glyphs: Record<string, IconName> = { gust: "layout-grid", dock: "windows", clock: "clock", tray: "chevron-up" };

function Taskbars({ editor }: { editor?: Editor }) {
  const [screen, setScreen] = createSignal({ width: 0, height: 0 });
  const icons = createMemo(() =>
    read<boolean>("luft.taskbar-show-pinned")
      ? read<string[]>("luft.favorite-apps")
          .slice(0, editor ? 4 : 6)
          .map((id) => app(id))
          .filter((info) => info.file && info.icon)
          .map((info) => info.icon)
      : [],
  );
  const current = createMemo(() => ({ arrangement: arrangement(), bars: bars() }));
  const [draft, preview] = createSignal<Layout | null>(null);
  const draw = (layout: Layout) => scene(layout, screen(), icons().length, present, !!editor);
  const drawn = createMemo(() => draw(current()));
  return (
    <view class="absolute inset-0" onLayout={(width, height) => setScreen({ width, height })}>
      {() => {
        if (!screen().width) return;
        const layout = draft() ?? current();
        const { bands, islands } = draft() ? draw(layout) : drawn();
        return (
          <>
            {bands.map(({ edge, x, y, width, height }) => (
              <view
                class="absolute"
                style={{
                  x,
                  y,
                  width,
                  height,
                  ...paint(layout.bars[edge].look, edge),
                  radius: layout.bars[edge].shape === "bar" ? 0 : 7,
                }}
              />
            ))}
            {islands.map(({ edge, x, y, width, height, size, handle, parts }) => {
              const vertical = isVerticalEdge(edge);
              const bar = layout.bars[edge];
              const ink = bar.look === "accent" ? colors.accentText : colors.text;
              return (
                <>
                  {bar.shape === "separate" && (
                    <view class="absolute rounded-small" style={{ x, y, width, height, ...paint(bar.look, edge) }} />
                  )}
                  {handle && (
                    <view class="absolute items-center justify-center" style={handle}>
                      <Icon name="grip" size={12} color={ink} />
                    </view>
                  )}
                  {parts.map(({ element, ...box }) => (
                    <view
                      class="absolute items-center justify-center gap-[3px]"
                      style={{ ...box, direction: vertical ? "column" : "row" }}
                    >
                      {element === "dock" && icons().length ? (
                        icons().map((src) => <image src={src} style={{ width: size, height: size }} />)
                      ) : element === "status" ? (
                        [<Icon name="wifi" size={11} color={ink} />, <Icon name="volume-2" size={11} color={ink} />]
                      ) : (
                        <Icon
                          name={glyphs[element] ?? "puzzle"}
                          size={Math.min(editor ? 15 : 12, size)}
                          color={ink}
                        />
                      )}
                    </view>
                  ))}
                </>
              );
            })}
          </>
        );
      }}
      {editor && <Targets editor={editor} current={current} drawn={drawn} screen={screen} preview={preview} />}
    </view>
  );
}

function Corner() {
  const edge = mainEdge(visible());
  return (
    <view
      class="absolute gap-1.5"
      style={{
        inset: [
          edge === "top" ? 8 : null,
          edge === "left" ? null : 8,
          edge === "top" ? null : 8,
          edge === "left" ? 8 : null,
        ],
        direction: isVerticalEdge(edge) ? "column" : "row",
        align: edge === "left" ? "start" : "end",
      }}
    >
      {read<boolean>("luft.taskbar-gust-button") && (
        <view class="size-6 items-center justify-center rounded-full" style={{ background: colors.glass }}>
          <Icon name="layout-grid" size={13} />
        </view>
      )}
      <view class="h-6 px-2 gap-1 items-center rounded-full" style={{ background: colors.glass }}>
        <Icon name="wifi" size={11} />
        <Icon name="volume-2" size={11} />
        <Icon name="clock" size={11} />
      </view>
    </view>
  );
}
