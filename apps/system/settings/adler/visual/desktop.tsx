import { app, createMemo, createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import {
  BUILT_IN_ELEMENTS,
  EDGES,
  completeArrangement,
  parseArrangement,
  isVerticalEdge,
  mainEdge,
  type Layout,
  type Bars,
  type StoredArrangement,
} from "../../../../../packages/web/taskbar/src/index";
import { paint, scene } from "../sections/taskbar/scene";
import { Targets, type Editor } from "../sections/taskbar/arrange";
import { read } from "../controls";
export function currentWallpaper() {
  const suffix = read("interface.color-scheme") === "prefer-dark" ? "-dark" : "";
  return read<string>("background.picture-uri" + suffix) || null;
}

export const arrangement = () =>
  completeArrangement(parseArrangement(read<StoredArrangement>("luft.taskbar-arrangement")), BUILT_IN_ELEMENTS);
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
export function Desktop({
  open,
  compact,
  children,
  editor,
}: {
  editor?: Editor;
  open?: () => void;
  compact?: boolean;
  children?: Child;
}) {
  const path = createMemo(currentWallpaper);
  const shown = createMemo(() => !compact && read<boolean>("luft.taskbar-shown"));
  return (
    <view
      class="relative items-center justify-center bg-raised rounded-[14px] overflow-hidden group"
      style={{ grow: 1.35, width: 0 }}
      onClick={open}
      accessibility={open ? { role: "button", label: t("settings-page-wallpaper") } : undefined}
    >
      {() =>
        path() ? (
          <image
            class="absolute inset-0 w-full h-full rounded-[14px]"
            style={open ? { groupHover: { opacity: 0.9 } } : undefined}
            src={path()!}
            fit="cover"
          />
        ) : (
          <Icon name="image" size={42} color={colors.muted} />
        )
      }
      {children}
      {!compact && (() => (shown() ? <Taskbars editor={editor} /> : <Corner />))}
    </view>
  );
}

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
  const draw = (layout: Layout) =>
    scene(layout, screen(), icons().length, read<boolean>("luft.taskbar-gust-button"), !!editor);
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
                    <view class="absolute rounded-[7px]" style={{ x, y, width, height, ...paint(bar.look, edge) }} />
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
                          name={
                            element === "gust"
                              ? "layout-grid"
                              : element === "dock"
                                ? "windows"
                                : element === "clock"
                                  ? "clock"
                                  : element === "tray"
                                    ? "chevron-up"
                                    : "puzzle"
                          }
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
  const edge = mainEdge(arrangement());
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
