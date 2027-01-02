import {
  after,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
  windowFullscreen,
  type Accessor,
} from "@lantharos/adler";
import { enter, Loading, t } from "@lantharos/kontur";
import { looks, type Item } from "../commands.ts";
import { thumbnail } from "../library/thumbnails.ts";
import { DOCK } from "../shell/dock.tsx";
import { Problem } from "../shell/problem.tsx";
import { fitPicture } from "../shell/shape.ts";
import { Stage, stageRadius } from "../shell/stage.tsx";
import { position, siblings } from "../shell/viewer.ts";
import { Zoom } from "../shell/zoom.tsx";
import { Details, detailed } from "./details.tsx";
import { photoGestures } from "./gestures.ts";
import { animate, createPhoto, redraw, type Opened } from "./photos.ts";
import { Picture } from "./picture.tsx";
import { Strip } from "./strip.tsx";
import { createViewport } from "./viewport.ts";

/** How long a photo takes to be whole again. */
const SHRINKS = 220;

const [lit, light] = createSignal<ReturnType<typeof createViewport> | null>(null);
/** Where the photo that's open lies, once it was read. */
export const viewport = lit;

function Placeholder({ item }: { item: Item }) {
  const look = thumbnail(item);
  return () => {
    const src = look();
    if (src) return <image class="absolute inset-0" src={src} fit="contain" />;
    return <Loading label={item.name} />;
  };
}

/** The photo that's open. */
export function PhotoView({ item }: { item: Accessor<Item> }) {
  const view = createViewport();
  const { stage, scale } = view;
  const beside = createMemo(() =>
    [siblings()[position() - 1], siblings()[position() + 1]].filter((near) => near?.kind === "image"),
  );
  const shown = createPhoto(item, beside as Accessor<Item[]>, () => Math.max(...stage()));
  const docked = () => looks().strip && siblings().length > 1;
  const [clipped, clip] = createSignal(false);
  createEffect(() => {
    if (view.zoomed()) clip(true);
    else onCleanup(after(SHRINKS, () => clip(false)));
  });
  onCleanup(() => light(null));

  function content({ item, photo }: Opened) {
    const read = photo();
    light(read ? () => view : null);
    if (read === undefined) return <Placeholder item={item} />;
    if (read === null) return <Problem item={item} title={t("magpie-photo-cant-show")} />;
    untrack(() => {
      view.show(read.width, read.height);
      fitPicture(read.width, read.height, docked() ? DOCK : 0);
    });
    return <Picture photo={read} viewport={view} />;
  }
  return (
    <view class="grow flex-col min-h-0" style={enter(0, 0, 0.985, 180)}>
      <view class="grow min-h-0">
        <Stage docked={docked}>
          <view class="absolute inset-0" onLayout={view.resize} {...photoGestures(view, () => item().path)}>
            <view
              class="absolute inset-0"
              style={() => (clipped() ? { clip: true, radius: stageRadius() } : { clip: false })}
            >
              {() => {
                const opened = shown();
                if (!opened) return;
                animate(opened);
                redraw(opened, () => {
                  const photo = opened.photo();
                  return photo ? Math.max(photo.width, photo.height) * scale() : 0;
                });
                return () => content(opened);
              }}
            </view>
          </view>
          <Zoom zoom={{ ...view, level: scale, smallest: () => !view.zoomed() }} docked={docked} />
        </Stage>
        {() => detailed() && !windowFullscreen() && <Details item={item} docked={docked} />}
      </view>
      {() =>
        docked() && (
          <Strip
            shape={() => {
              const [width, height] = view.photo();
              return width ? width / height : 1;
            }}
          />
        )
      }
    </view>
  );
}
