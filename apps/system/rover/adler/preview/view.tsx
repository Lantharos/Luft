import { createEffect, createMemo, createSignal, displaysOn, feed, onCleanup, onKey, post, untrack } from "@lantharos/adler";
import { colors, Icon, IconButton, Spinner, t } from "@luft/porcelain";
import type { Entry } from "../model.ts";

let serial = 0;
const error = feed<number>("preview.error");
const playback = feed<[number, number, number, boolean, boolean]>("preview.playback");
const page = feed<[number, number, number]>("preview.page");
const send = (action: string, values: object = {}) => post("rover.preview", { action, ...values });

export function previewKind(entry: Entry) {
  if (entry.directory || entry.locked || !entry.uri.startsWith("file:")) return;
  const mime = entry.mimeType;
  if (mime === "application/pdf") return "pdf";
  if (mime?.startsWith("image/")) return "image";
  if (mime?.startsWith("video/")) return "video";
  if (mime?.startsWith("audio/")) return "audio";
}

type Kind = NonNullable<ReturnType<typeof previewKind>>;

export function Preview({ entry, kind }: { entry: Entry; kind: Kind }) {
  const id = ++serial;
  if (kind === "image" && entry.thumbnail) return <Pages id={id} src={entry.thumbnail} pdf={false} />;
  send("open", { kind, uri: entry.uri, id });
  onCleanup(() => send("close"));
  return () =>
    error() === id ? (
      <view class="h-[190px] items-center justify-center text-muted text-sm">{t("rover-preview-unavailable")}</view>
    ) : kind === "video" || kind === "audio" ? (
      <Player id={id} video={kind === "video"} />
    ) : (
      <Pages id={id} pdf={kind === "pdf"} />
    );
}

function Pages({ id, pdf, src }: { id: number; pdf: boolean; src?: string }) {
  const ready = () => page()?.[0] === id;
  const count = () => (ready() ? page()![2] : 0);
  const [index, select] = createSignal(0);
  const [zoom, setZoom] = createSignal(1);
  const [position, move] = createSignal({ x: 0, y: 0 });
  let original = position();
  const [size, measure] = createSignal({ width: 0, height: 0 });
  function step(delta: number) {
    const next = index() + delta;
    if (next < 0 || next >= count()) return;
    select(next);
    move({ x: 0, y: 0 });
    send("page", { index: next });
  }
  function resize(by: number) {
    setZoom(Math.min(3, Math.max(1, zoom() + by)));
    pan(position().x, position().y);
  }
  function pan(x: number, y: number) {
    const limit = (v: number, size: number) => Math.max((-size * (zoom() - 1)) / 2, Math.min((size * (zoom() - 1)) / 2, v));
    move({ x: limit(x, size().width), y: limit(y, size().height) });
  }
  onKey((key) => {
    if (key.key === "Next") step(1);
    if (key.key === "Prior") step(-1);
    if (key.key === "plus" || key.key === "equal") resize(0.5);
    if (key.key === "minus") resize(-0.5);
  });
  return (
    <view class="flex-col gap-2 min-h-0">
      <view
        class="h-[400px] min-h-0 overflow-hidden rounded-[12px] items-center justify-center bg-recess"
        onLayout={(width, height) => measure({ width, height })}
        onDrag={{
          start: () => {
            original = position();
          },
          move: (dx, dy) => pan(original.x + dx, original.y + dy),
        }}
        onScroll={(y, x) => pan(position().x - x, position().y - y)}
      >
        <image
          src={src ?? "frame:rover.preview"}
          fit="contain"
          class="absolute"
          style={() => ({ width: zoom() * size().width, height: zoom() * size().height, x: position().x, y: position().y })}
        />
        {() => !src && (!ready() || page()?.[1] !== index()) && <Spinner />}
      </view>
      <view class="items-center justify-center gap-2 shrink-0">
        {pdf && (
          <>
            <IconButton
              label={t("rover-preview-previous-page")}
              icon="go-previous"
              disabled={() => index() === 0}
              onClick={() => step(-1)}
            />
            <view class="text-sm tabular-nums text-muted">{() => (ready() ? `${index() + 1} / ${count()}` : "")}</view>
            <IconButton
              label={t("rover-preview-next-page")}
              icon="go-next"
              disabled={() => index() + 1 >= count()}
              onClick={() => step(1)}
            />
            <view class="w-px bg-line h-4 mx-2" />
          </>
        )}
        <IconButton
          label={t("rover-preview-smaller")}
          icon="minus"
          disabled={() => zoom() === 1}
          onClick={() => resize(-0.5)}
        />
        <IconButton label={t("rover-preview-larger")} icon="plus" disabled={() => zoom() === 3} onClick={() => resize(0.5)} />
      </view>
    </view>
  );
}

export function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Player({ id, video }: { id: number; video: boolean }) {
  const state = createMemo(() => (playback()?.[0] === id ? playback() : undefined));
  const playing = createMemo(() => state()?.[3] ?? false);
  const muted = createMemo(() => state()?.[4] ?? false);
  const duration = () => state()?.[2] ?? 0;
  const [draft, setDraft] = createSignal<number | null>(null);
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
    <view class="flex-col gap-3 min-h-0">
      <view
        class="rounded-[12px] items-center justify-center overflow-hidden"
        style={{ height: video ? 360 : 150, background: video ? "#000000" : colors.recess }}
        onClick={toggle}
      >
        {video ? (
          <image src="frame:rover.preview" class="w-full h-full" fit="contain" />
        ) : (
          <Icon name="music" size={52} color={colors.accent} />
        )}
        {() =>
          !state() && (
            <view class="absolute">
              <Spinner />
            </view>
          )
        }
      </view>
      <view class="items-center gap-2.5 shrink-0">
        {() =>
          playing() ? (
            <IconButton icon="media-playback-pause" label={t("ui-media-pause")} onClick={toggle} />
          ) : (
            <IconButton icon="media-playback-start" label={t("ui-media-play")} onClick={toggle} />
          )
        }
        <view class="tabular-nums text-sm">{() => time(fraction() * duration())}</view>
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
            <view class="h-full rounded-full" style={() => ({ background: colors.accent, width: `${fraction() * 100}%` })} />
          </view>
          <view
            class="absolute size-3 rounded-full"
            style={() => ({ background: colors.accent, x: fraction() * (width() - 12) })}
          />
        </view>
        <view class="tabular-nums text-sm text-muted">{() => time(duration())}</view>
        {() =>
          muted() ? (
            <IconButton icon="volume-x" label={t("ui-media-unmute")} onClick={mute} />
          ) : (
            <IconButton icon="volume-2" label={t("ui-media-mute")} onClick={mute} />
          )
        }
      </view>
    </view>
  );
}
