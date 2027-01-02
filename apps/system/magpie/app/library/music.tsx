import { Empty, Icon, Loading, t } from "@lantharos/kontur";
import { openAlbum } from "../music/follow.ts";
import { Cover } from "../music/cover.tsx";
import { song } from "../music/player.ts";
import { Grid, PAD } from "./grid.tsx";
import { query } from "./section.ts";
import { foundRecords, songs } from "./songs.ts";

const TITLES = 40;
const place = { offset: 0 };

export function Music() {
  return (
    <Grid
      label={t("magpie-place-music")}
      items={foundRecords}
      by={({ key }) => key}
      name={({ name }) => name}
      open={({ songs }) => openAlbum(songs)}
      wide={196}
      tall={(width) => width + PAD + TITLES}
      place={place}
      empty={() =>
        songs.complete() ? (
          <Empty icon="music" title={t(query() ? "magpie-search-nothing" : "magpie-gallery-empty")} />
        ) : (
          <Loading label={t("magpie-place-music")} />
        )
      }
    >
      {(record, width) => (
        <>
          <view class="shrink-0">
            <Cover art={() => record().art} size={width} style={{ radius: 9 }} />
            {() =>
              record().songs.some(({ path }) => path === song()?.path) && (
                <view
                  class="absolute size-8 items-center justify-center rounded-full"
                  style={{ inset: [null, 9, 9, null], background: "#ffffff" }}
                >
                  <Icon name="audio-lines" size={16} color="#161616" />
                </view>
              )
            }
          </view>
          <view class="flex-col px-0.5">
            <view class="text-body font-semibold truncate">{() => record().name}</view>
            <view class="text-caption text-muted truncate">
              {() => (record().artist === undefined ? t("magpie-music-various") : record().artist)}
            </view>
          </view>
        </>
      )}
    </Grid>
  );
}
