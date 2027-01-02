import { createSignal, requestClose, windowAction } from "@lantharos/adler";
import { Icon, press, t, type IconName } from "@lantharos/kontur";
import type { Film } from "./film.ts";
import { endSmall } from "./small.ts";
import { Caption } from "./view.tsx";

/** How far the film is pulled before the window comes along. */
const PULL = 4;

function Round({ icon, label, size, onClick }: { icon: () => IconName; label: () => string; size: number; onClick: () => void }) {
  return (
    <view
      class="items-center justify-center rounded-full"
      style={{ width: size, height: size, background: "#000000a0", hover: { background: "#000000d0" }, pressed: press(0.92) }}
      accessibility={() => ({ role: "button", label: label() })}
      onClick={onClick}
    >
      {() => <Icon name={icon()} size={Math.round(size * 0.44)} color="#ffffff" />}
    </view>
  );
}

/** A film that fills a small window, with its controls while the pointer is on it. */
export function SmallFilm({ film }: { film: Film }) {
  const [height, resize] = createSignal(0);
  const [over, point] = createSignal(false);
  const { playing, time, length } = film;
  let held = false;
  return (
    <view
      class="grow items-center justify-center overflow-hidden"
      style={{ background: "#000000" }}
      onLayout={(_, height) => resize(height)}
      onHover={point}
      onDrag={{
        start: () => (held = true),
        move: (x, y) => {
          if (!held || Math.hypot(x, y) < PULL) return;
          held = false;
          windowAction("move");
        },
      }}
      onClick={film.toggle}
    >
      <image class="absolute size-full" src="frame:film" fit="contain" />
      <Caption film={film} height={height} raised={() => 0} />
      <view
        class="absolute inset-0 items-center justify-center"
        style={() => ({ opacity: over() || !playing() ? 1 : 0, settle: "smooth" })}
      >
        <Round
          icon={() => (playing() ? "pause" : "play")}
          label={() => t(playing() ? "magpie-music-pause" : "magpie-music-play")}
          size={52}
          onClick={film.toggle}
        />
        <view class="absolute gap-1.5" style={{ inset: [10, 10, null, null] }}>
          <Round icon={() => "maximize"} label={() => t("magpie-video-leave-picture")} size={30} onClick={endSmall} />
          <Round icon={() => "window-close"} label={() => t("magpie-close")} size={30} onClick={requestClose} />
        </view>
        <view class="absolute rounded-full overflow-hidden" style={{ inset: [null, 12, 12, 12], height: 4, background: "#ffffff50" }}>
          <view
            class="h-full"
            style={() => ({ width: `${length() ? (time() / length()) * 100 : 0}%`, background: "#ffffff" })}
          />
        </view>
      </view>
    </view>
  );
}
