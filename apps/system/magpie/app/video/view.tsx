import { createEffect, createMemo, createSignal, onCleanup, untrack, windowFullscreen, type Accessor } from "@lantharos/adler";
import { enter, formats, IconButton, MenuButton, t } from "@lantharos/kontur";
import type { Item } from "../commands.ts";
import { clock } from "../playback/clock.ts";
import { VolumeButton } from "../playback/volume.tsx";
import { twice } from "../shell/clicks.ts";
import { Dock, DOCK, FLOATS, Main } from "../shell/dock.tsx";
import { controls, toggleFullscreen } from "../shell/fullscreen.ts";
import { fitPicture } from "../shell/shape.ts";
import { Problem } from "../shell/problem.tsx";
import { Stage, stageRadius, stageShadow } from "../shell/stage.tsx";
import { createFilm, type Film } from "./film.ts";
import { endSmall, small, startSmall } from "./small.ts";
import { SmallFilm } from "./smallView.tsx";
import { FilmStrip, PREVIEW } from "./strip.tsx";
import { subtitleMenu } from "./subtitles.ts";

const SMALL = 720;
const PLAIN = 16 / 9;
const [watched, watch] = createSignal<Film | null>(null);
/** The film that's open. */
export const film = watched;

/** How large a film would like to be, which is no smaller than a small window. */
function shownSize([width, height]: readonly [number, number]): [number, number] {
  const larger = Math.max(1, SMALL / width);
  return [width * larger, height * larger];
}

const shapeOf = (film: Film) => {
  const size = film.size();
  return size ? size[0] / size[1] : PLAIN;
};

/** What's said over the lower end of a film. */
export function Caption({ film, height, raised }: { film: Film; height: Accessor<number>; raised: Accessor<number> }) {
  return () =>
    film.caption() && (
      <view
        class="absolute justify-center"
        style={() => ({ inset: [null, 24, Math.round(height() * 0.06), 24], y: -raised(), settle: "smooth" })}
      >
        <view
          class="text-center font-semibold"
          style={() => ({
            fontSize: Math.round(Math.min(40, Math.max(14, height() * 0.045))),
            lineHeight: 1.35,
            color: "#ffffff",
            textShadow: { y: 1, blur: 6, color: "#000000d0" },
          })}
        >
          {film.caption()}
        </view>
      </view>
    );
}

function Picture({ film, peeking }: { film: Film; peeking: Accessor<boolean> }) {
  const [room, resize] = createSignal<[number, number]>([0, 0]);
  const shown = createMemo(() => {
    const [width, height] = room();
    const shape = shapeOf(film);
    return width > height * shape ? [height * shape, height] : [width, width / shape];
  });
  const raised = () =>
    (windowFullscreen() && controls() ? DOCK + FLOATS : 0) + (peeking() ? PREVIEW / shapeOf(film) - 20 : 0);
  return (
    <view
      class="absolute inset-0 items-center justify-center"
      onLayout={(...size) => resize(size)}
      onClick={twice(toggleFullscreen, film.toggle)}
    >
      <view
        class="overflow-hidden"
        style={() => ({
          width: shown()[0]!,
          height: shown()[1]!,
          radius: stageRadius(),
          background: "#000000",
          opacity: film.size() ? 1 : 0,
          boxShadow: windowFullscreen() ? undefined : stageShadow,
        })}
      >
        <image class="size-full" src="frame:film" />
        <Caption film={film} height={() => shown()[1]!} raised={raised} />
      </view>
    </view>
  );
}

function Controls({ film, path, peek }: { film: Film; path: string; peek: (peeking: boolean) => void }) {
  const { time, length, playing } = film;
  const captioned = () => film.tracks().length > 0 || film.files().length > 0;
  return (
    <Dock
      start={
        <>
          <Main
            icon={() => (playing() ? "pause" : "play")}
            label={() => t(playing() ? "magpie-music-pause" : "magpie-music-play")}
            onClick={film.toggle}
          />
          <view class="text-body font-medium tabular-nums justify-center" style={{ minWidth: 48 }}>
            {() => clock(time())}
          </view>
        </>
      }
      end={
        <>
          <VolumeButton />
          {() =>
            captioned() && (
              <MenuButton
                icon="captions"
                label={t("magpie-video-subtitles")}
                side="top"
                selected={() => !!film.subtitles()}
                groups={() => subtitleMenu(film)}
              />
            )
          }
          {() =>
            !windowFullscreen() && (
              <IconButton
                icon="picture-in-picture-2"
                label={t("magpie-video-picture-in-picture")}
                onClick={() => startSmall(untrack(() => shapeOf(film)))}
              />
            )
          }
          {() => (
            <IconButton
              icon={windowFullscreen() ? "minimize" : "maximize"}
              label={t(windowFullscreen() ? "magpie-video-leave-fullscreen" : "magpie-video-fullscreen")}
              onClick={toggleFullscreen}
            />
          )}
        </>
      }
    >
      <FilmStrip path={path} length={length} time={time} seek={film.seek} shape={() => shapeOf(film)} peek={peek} />
    </Dock>
  );
}

function FilmView({ item }: { item: Item }) {
  const film = untrack(() => createFilm(item));
  const [peeking, peek] = createSignal(false);
  watch(() => film);
  createEffect(() => {
    const size = film.size();
    if (size) untrack(() => fitPicture(...shownSize(size), DOCK));
  });
  onCleanup(() => watch(null));
  const problem = (codecs: string[]) =>
    codecs.length
      ? t("magpie-video-unsupported", { codecs: new Intl.ListFormat(formats()).format(codecs) })
      : t("magpie-video-cant-play");
  return () => {
    const codecs = film.failed();
    if (small()) return <SmallFilm film={film} />;
    return (
      <view class="grow flex-col min-h-0">
        <view class="grow min-h-0">
          <Stage docked={() => !codecs}>
            {codecs ? (
              <Problem item={item} title={problem(codecs)} detail={t("magpie-video-another-app")} />
            ) : (
              <Picture film={film} peeking={peeking} />
            )}
          </Stage>
        </view>
        {!codecs && <Controls film={film} path={item.path} peek={peek} />}
      </view>
    );
  };
}

/** The video that's open. */
export function VideoView({ item }: { item: Accessor<Item> }) {
  const path = createMemo(() => item().path);
  onCleanup(endSmall);
  return (
    <view class="grow flex-col min-h-0" style={enter(0, 0, 0.985, 180)}>
      {() => {
        path();
        return <FilmView item={untrack(item)} />;
      }}
    </view>
  );
}
