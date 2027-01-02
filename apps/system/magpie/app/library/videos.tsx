import { createMemo, createSignal } from "@lantharos/adler";
import { Empty, Icon, Loading, t } from "@lantharos/kontur";
import { positions, type Item, type Position, type Shot } from "../commands.ts";
import { clock } from "../playback/clock.ts";
import { fileItems } from "../shell/files.ts";
import { stem, uriOf } from "../shell/kinds.ts";
import { view } from "../shell/viewer.ts";
import { Stills } from "../video/strip.tsx";
import { Grid, PAD } from "./grid.tsx";
import { query } from "./section.ts";
import { films, foundFilms, lengthOf } from "./shots.ts";
import { largeThumbnail } from "./thumbnails.ts";

const SHAPE = 16 / 9;
const TITLE = 20;
const place = { offset: 0 };

function Poster({ item }: { item: Item }) {
  const look = largeThumbnail(item);
  return () => {
    const src = look();
    return src ? <image class="absolute size-full" src={src} /> : src === null && <Icon name="film" size={26} />;
  };
}

/** The video someone watched last, to go on with. */
function Continue({ shot, left }: { shot: Shot; left: Position }) {
  const [width, resize] = createSignal(0);
  const [strip, measure] = createSignal(0);
  return (
    <view
      class="items-center justify-center overflow-hidden bg-raised"
      style={() => ({ height: Math.round(width() * 0.36), radius: 13, margin: [PAD, PAD, 10, PAD], hover: { opacity: 0.94 } })}
      accessibility={{ role: "button", label: stem(shot.name) }}
      onLayout={(width) => resize(width)}
      onClick={() => view(shot, foundFilms)}
    >
      <Poster item={shot} />
      <view
        class="absolute items-center gap-3"
        style={{ inset: [null, 12, 12, 12], height: 62, padding: [0, 11, 0, 11], radius: 14, background: "#0e0e0ed0", color: "#ffffff" }}
      >
        <view class="shrink-0 size-10 items-center justify-center rounded-full" style={{ background: "#ffffff" }}>
          <Icon name="play" size={18} color="#161616" />
        </view>
        <view class="shrink-0 flex-col" style={{ maxWidth: 180 }}>
          <view class="text-label font-semibold truncate">{stem(shot.name)}</view>
          <view class="text-caption tabular-nums" style={{ color: "#ffffffb0" }}>
            {t("magpie-video-left", { time: clock(left.length - left.at) })}
          </view>
        </view>
        <view class="grow min-w-0 pl-1" style={{ height: 40 }} onLayout={(width) => measure(width)}>
          <Stills name="continue" path={shot.path} length={() => left.length} time={() => left.at} width={strip} height={40} radius={8} />
        </view>
      </view>
    </view>
  );
}

export function Videos() {
  const last = createMemo(() => {
    if (query()) return;
    for (const left of positions()) {
      const shot = films.items().find(({ path, size }) => path === left.path && size === left.size);
      if (shot) return { shot, left };
    }
  });
  return (
    <Grid
      label={t("magpie-place-videos")}
      items={foundFilms}
      by={({ path }) => path}
      name={({ name }) => stem(name)}
      open={(shot) => view(shot, foundFilms)}
      wide={236}
      tall={(width) => width / SHAPE + PAD + TITLE}
      place={place}
      menu={([shot]) => (shot ? [fileItems(shot)] : [])}
      item={({ path }) => ({ givesFiles: () => ({ uris: [uriOf(path)] }) })}
      lead={
        <view class="flex-col">
          {() => {
            const found = last();
            return found && <Continue {...found} />;
          }}
        </view>
      }
      empty={() =>
        films.complete() ? (
          <Empty icon="film" title={t(query() ? "magpie-search-nothing" : "magpie-gallery-empty")} />
        ) : (
          <Loading label={t("magpie-place-videos")} />
        )
      }
    >
      {(shot, width) => (
        <>
          <view
            class="shrink-0 items-center justify-center overflow-hidden bg-raised"
            style={() => ({ width: width(), height: width() / SHAPE, radius: 9 })}
          >
            {() => <Poster item={shot()} />}
            {() => {
              const length = lengthOf(shot().path);
              return (
                length !== undefined && (
                  <view
                    class="absolute px-2 py-0.5 rounded-full text-caption font-semibold tabular-nums"
                    style={{ inset: [null, 7, 7, null], background: "#000000a8", color: "#ffffff" }}
                  >
                    {clock(length)}
                  </view>
                )
              );
            }}
          </view>
          <view class="text-body font-medium truncate px-0.5">{() => stem(shot().name)}</view>
        </>
      )}
    </Grid>
  );
}
