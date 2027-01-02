import { createEffect, createMemo, createSignal, onCleanup, onKey, untrack } from "@lantharos/adler";
import { displaysOn, feed, post } from "@lantharos/adler/shell";
import { colors, enter, Icon, IconButton, Spinner, t } from "@lantharos/kontur";
import { embedded, sourceUri, thumbnail } from "./pictures/thumbnails.ts";
import { isPlace, type Entry } from "../model.ts";

let serial = 0;
const error = feed<number>("preview.error");
const playback = feed<[number, number, number, boolean, boolean]>("preview.playback");
const page = feed<[number, number, number]>("preview.page");
const send = (action: string, values: object = {}) => post("rover.preview", { action, ...values });

export function previewKind(entry: Entry) {
  if (entry.directory || entry.locked || !isPlace(sourceUri(entry))) return;
  const mime = entry.mimeType;
  if (mime === "application/pdf" || /\.pdf$/i.test(entry.name)) return "pdf";
  if (mime?.startsWith("image/") || embedded(entry)) return "image";
  if (mime?.startsWith("video/")) return "video";
  if (mime?.startsWith("audio/")) return "audio";
}

type Kind = NonNullable<ReturnType<typeof previewKind>>;

export function pagination() {
  const [index, select] = createSignal(0);
  const [count, total] = createSignal(0);
  function step(by: number) {
    const next = index() + by;
    if (next < 0 || next >= count()) return;
    select(next);
  }
  onKey(({ key }) => {
    if (key === "Next") step(1);
    if (key === "Prior") step(-1);
  });
  const controls = () =>
    count() > 1 && (
      <view class="items-center gap-1">
        <IconButton
          icon="go-previous"
          label={t("rover-preview-previous-page")}
          disabled={() => index() === 0}
          onClick={() => step(-1)}
        />
        <view class="text-body tabular-nums text-muted">{() => `${index() + 1} / ${count()}`}</view>
        <IconButton
          icon="go-next"
          label={t("rover-preview-next-page")}
          disabled={() => index() + 1 >= count()}
          onClick={() => step(1)}
        />
      </view>
    );
  return {
    index,
    total,
    controls,
    reset: () => {
      select(0);
      total(0);
    },
  };
}
export type Pager = ReturnType<typeof pagination>;

export function Preview({ entry, kind, pager }: { entry: Entry; kind: Kind; pager: Pager }) {
  const id = ++serial;
  if (kind === "image" && entry.thumbnail) return <Pages id={id} src={entry.thumbnail} pager={pager} />;
  send("open", { kind, uri: sourceUri(entry), id });
  onCleanup(() => send("close"));
  return () =>
    error() === id ? (
      <view class="h-[190px] items-center justify-center text-muted text-body">{t("rover-preview-unavailable")}</view>
    ) : kind === "video" || kind === "audio" ? (
      <Player id={id} video={kind === "video"} cover={kind === "audio" ? thumbnail(entry) : undefined} />
    ) : (
      <Pages id={id} pager={pager} />
    );
}

function Pages({ id, pager, src }: { id: number; pager: Pager; src?: string }) {
  const ready = () => page()?.[0] === id;
  createEffect(() => pager.total(ready() ? page()![2] : 0));
  const [zoom, setZoom] = createSignal(1);
  const [position, move] = createSignal({ x: 0, y: 0 });
  let original = position();
  const [size, measure] = createSignal({ width: 0, height: 0 });
  let shown = 0;
  createEffect(() => {
    const index = pager.index();
    if (shown === index) return;
    shown = index;
    move({ x: 0, y: 0 });
    send("page", { index });
  });
  function resize(by: number) {
    setZoom(Math.min(3, Math.max(1, zoom() + by)));
    pan(position().x, position().y);
  }
  function pan(x: number, y: number) {
    const limit = (v: number, size: number) =>
      Math.max((-size * (zoom() - 1)) / 2, Math.min((size * (zoom() - 1)) / 2, v));
    move({ x: limit(x, size().width), y: limit(y, size().height) });
  }
  onKey((key) => {
    if (key.key === "plus" || key.key === "equal") resize(0.5);
    if (key.key === "minus") resize(-0.5);
  });
  return (
    <view
      class="w-full h-full overflow-hidden items-center justify-center"
      onLayout={(width, height) => measure({ width, height })}
      onDrag={{
        start: () => {
          original = position();
        },
        move: (dx, dy) => pan(original.x + dx, original.y + dy),
      }}
      onScroll={(y) => resize(-y / 250)}
      onClick={() => resize(zoom() === 1 ? 1 : -2)}
    >
      <image
        src={src ?? "frame:rover.preview"}
        fit="contain"
        class="absolute"
        style={() => ({
          width: zoom() * size().width,
          height: zoom() * size().height,
          x: position().x,
          y: position().y,
        })}
      />
      {() => !src && (!ready() || page()?.[1] !== pager.index()) && <Spinner />}
    </view>
  );
}

export function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Player({ id, video, cover }: { id: number; video: boolean; cover?: () => string | null | undefined }) {
  const state = createMemo(() => (playback()?.[0] === id ? playback() : undefined));
  const playing = createMemo(() => state()?.[3] ?? false);
  const muted = createMemo(() => state()?.[4] ?? false);
  const duration = () => state()?.[2] ?? 0;
  const [draft, setDraft] = createSignal<number | null>(null);
  const [hover, point] = createSignal(false);
  const controlsVisible = createMemo(() => !video || hover() || !playing() || draft() !== null);
  const fraction = () => draft() ?? Math.min(1, (state()?.[1] ?? 0) / (duration() || 1));
  const play = (playing: boolean) => send("play", { playing });
  const toggle = () => play(!playing());
  const mute = () => send("mute", { muted: !muted() });
  let origin = 0,
    x = 0,
    resume = false;
  const [width, setWidth] = createSignal(1);
  const at = (n: number) => Math.min(1, Math.max(0, n / width()));
  const seek = (value: number) => send("seek", { millis: Math.round(duration() * value) });
  createEffect(() => {
    if (!displaysOn()) {
      resume = untrack(playing);
      play(false);
    } else if (resume) {
      play(true);
      resume = false;
    }
  });
  onKey((key) => {
    if (key.key === "m" && !key.repeat) mute();
    if (key.key === "k" && !key.repeat) toggle();
    if (key.key === "Right" || key.key === "Left")
      seek(Math.max(0, Math.min(1, fraction() + (key.key === "Right" ? 5000 : -5000) / (duration() || 1))));
  });
  return (
    <view class="w-full h-full flex-col items-center justify-center gap-3" onHover={video ? point : undefined}>
      <view
        class="w-full min-h-0 items-center justify-center overflow-hidden"
        style={{ height: video ? "100%" : 220 }}
        onMove={video ? () => point(true) : undefined}
        onClick={toggle}
      >
        {video ? (
          <image src="frame:rover.preview" class="w-full h-full" fit="contain" />
        ) : (
          () =>
            cover?.() ? (
              <image class="size-[210px]" fit="contain" src={cover()!} />
            ) : (
              <Icon name="music" size={140} color={colors.accent} />
            )
        )}
        {() =>
          !state() && (
            <view class="absolute">
              <Spinner />
            </view>
          )
        }
      </view>
      {() =>
        controlsVisible() && (
          <view
            class="items-center gap-2.5 shrink-0"
            style={{
              ...enter(0, 4, 1, 145),
              width: "90%",
              maxWidth: video ? 620 : 480,
              ...(video
                ? {
                    position: "absolute",
                    inset: [null, null, 16, null],
                    background: colors.popup,
                    radius: 15,
                    padding: [6, 8, 6, 8],
                  }
                : {}),
            }}
          >
            {() =>
              playing() ? (
                <IconButton icon="media-playback-pause" label={t("ui-media-pause")} onClick={toggle} />
              ) : (
                <IconButton icon="media-playback-start" label={t("ui-media-play")} onClick={toggle} />
              )
            }
            <view class="tabular-nums text-body">{() => time(fraction() * duration())}</view>
            <view
              class="grow min-w-0 h-8 items-center"
              accessibility={{ role: "slider", label: t("ui-media-position") }}
              onLayout={(w) => setWidth(w)}
              onMove={(n) => (x = n)}
              onClick={() => seek(at(x))}
              onDrag={{
                start: (n) => {
                  origin = n;
                  setDraft(at(n));
                },
                move: (dx) => setDraft(at(origin + dx)),
                end: () => {
                  seek(fraction());
                  setDraft(null);
                },
                cancel: () => setDraft(null),
              }}
            >
              <view class="grow h-[5px] bg-selected rounded-full">
                <view
                  class="h-full rounded-full"
                  style={() => ({ background: colors.accent, width: `${fraction() * 100}%` })}
                />
              </view>
              <view
                class="absolute size-3 rounded-full"
                style={() => ({ background: colors.accent, x: fraction() * (width() - 12) })}
              />
            </view>
            <view class="tabular-nums text-body text-muted">{() => time(duration())}</view>
            {() =>
              muted() ? (
                <IconButton icon="volume-x" label={t("ui-media-unmute")} onClick={mute} />
              ) : (
                <IconButton icon="volume-2" label={t("ui-media-mute")} onClick={mute} />
              )
            }
          </view>
        )
      }
    </view>
  );
}
