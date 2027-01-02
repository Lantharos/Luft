import { untrack } from "@lantharos/adler";
import { Icon, IconButton, MenuButton, t, type MenuGroups } from "@lantharos/kontur";
import { changeVisualizer, visualizer, type Style } from "../commands.ts";
import { clock } from "../playback/clock.ts";
import { VolumeButton } from "../playback/volume.tsx";
import { Dock, Main, STRIP } from "../shell/dock.tsx";
import { Cover } from "./cover.tsx";
import { showSong } from "./follow.ts";
import * as player from "./player.ts";
import { artistOf, titleOf } from "./queue.ts";
import { Wave } from "./wave.tsx";

const { song, playing, time, length } = player;

export const playLabel = () => t(playing() ? "magpie-music-pause" : "magpie-music-play");

/** The song that plays beside its cover, which opens it. */
function Now() {
  return (
    <view
      class="items-center gap-3 rounded-row"
      style={{ width: 216, hover: { opacity: 0.85 } }}
      accessibility={{ role: "button", label: t("magpie-music-show") }}
      onClick={showSong}
    >
      <Cover art={() => song()?.art} size={() => STRIP} style={{ radius: 9 }} />
      <view class="grow min-w-0 flex-col">
        <view class="text-body font-semibold truncate">{() => song() && titleOf(song()!)}</view>
        <view class="text-caption text-muted truncate">{() => song() && artistOf(song()!)}</view>
      </view>
    </view>
  );
}

const STYLES: [Style, "magpie-visualizer-spectrum" | "magpie-visualizer-ring" | "magpie-visualizer-fields"][] = [
  ["spectrum", "magpie-visualizer-spectrum"],
  ["ring", "magpie-visualizer-ring"],
  ["fields", "magpie-visualizer-fields"],
];

const visualizerMenu = (): MenuGroups => [
  [
    {
      label: t("magpie-visualizer-off"),
      checked: !visualizer().on,
      onClick: () => void changeVisualizer({ ...visualizer(), on: false }),
    },
  ],
  STYLES.map(([style, name]) => ({
    label: t(name),
    checked: visualizer().on && visualizer().style === style,
    onClick: () => void changeVisualizer({ on: true, style }),
  })),
];

const REPEATS = {
  None: "magpie-music-repeat",
  Playlist: "magpie-music-repeat-one",
  Track: "magpie-music-stop-repeating",
} as const;

/** The song that plays and everything to do with it. */
export function SongDock({ beside }: { beside?: boolean }) {
  return (
    <Dock
      start={
        <>
          {beside && <Now />}
          <IconButton icon="skip-back" label={t("magpie-music-previous")} onClick={player.previous} />
          <Main icon={() => (playing() ? "pause" : "play")} label={playLabel} onClick={player.toggle} />
          <IconButton
            icon="skip-forward"
            label={t("magpie-music-next")}
            disabled={() => !player.hasNext()}
            onClick={player.next}
          />
        </>
      }
      end={
        <>
          <view class="text-body font-medium tabular-nums justify-center" style={{ minWidth: 44 }}>
            {() => clock(length() - time())}
          </view>
          <IconButton
            icon="shuffle"
            label={t("magpie-music-shuffle")}
            selected={player.shuffling}
            onClick={() => player.setShuffling(!untrack(player.shuffling))}
          />
          {() => (
            <IconButton
              icon={player.repeating() === "Track" ? "repeat-1" : "repeat"}
              label={t(REPEATS[player.repeating()])}
              selected={player.repeating() !== "None"}
              onClick={player.nextRepeat}
            />
          )}
          <VolumeButton />
          {!beside && (
            <MenuButton
              icon="audio-waveform"
              label={t("magpie-music-visualizer")}
              side="top"
              selected={() => visualizer().on}
              groups={visualizerMenu}
            />
          )}
        </>
      }
    >
      <Wave />
    </Dock>
  );
}

/** The song that plays, at the top of everything else. */
export function NowPlaying() {
  return () =>
    song() && (
      <view class="shrink-0 items-center rounded-full bg-raised" style={{ height: 34, padding: [0, 2, 0, 4], gap: 4 }}>
        <view
          class="items-center gap-2"
          style={{ hover: { opacity: 0.85 } }}
          accessibility={{ role: "button", label: t("magpie-music-show") }}
          onClick={showSong}
        >
          <Cover art={() => song()?.art} size={() => 26} style={{ radius: 13 }} />
          <view class="text-body font-medium truncate" style={{ maxWidth: 150 }}>
            {() => song() && titleOf(song()!)}
          </view>
        </view>
        <view
          class="size-[30px] items-center justify-center rounded-full"
          style={{ hover: { opacity: 0.7 } }}
          accessibility={() => ({ role: "button", label: playLabel() })}
          onClick={player.toggle}
        >
          {() => <Icon name={playing() ? "pause" : "play"} size={15} />}
        </view>
      </view>
    );
}
