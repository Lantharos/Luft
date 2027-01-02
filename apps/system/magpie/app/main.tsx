import { createMemo, keep, render, restored, scheme, windowFullscreen, withScheme } from "@lantharos/adler";
import { Empty, panelInset, Panel, t, WindowFrame } from "@lantharos/kontur";
import type { Item } from "./commands.ts";
import { DocumentView } from "./document/view.tsx";
import { FontView } from "./font/view.tsx";
import { Library } from "./library/view.tsx";
import { followSongs } from "./music/follow.ts";
import { SongView } from "./music/view.tsx";
import { runSlideshow } from "./photo/slideshow.ts";
import { PhotoView } from "./photo/view.tsx";
import { dropFiles, followLaunches } from "./shell/files.ts";
import { followPointer, stir } from "./shell/fullscreen.ts";
import { Header, HEADER } from "./shell/header.tsx";
import { followKeys } from "./shell/keyboard.ts";
import { basename } from "./shell/kinds.ts";
import { followSize } from "./shell/shape.ts";
import { bringBack, followFiles, kept, open, unopenable, type Kept } from "./shell/viewer.ts";
import { small } from "./video/small.ts";
import { VideoView } from "./video/view.tsx";

/** The window behind a photo or a page, which takes nothing away from it. */
const BACKDROP = { light: "#f3f3f2", dark: "#101010" };

function Backdrop() {
  return () =>
    open() && (
      <view
        class="absolute inset-0"
        style={() => (windowFullscreen() ? { background: "#000000" } : { background: BACKDROP, opacity: 0.86 })}
      />
    );
}

function View() {
  const kind = createMemo(() => open()?.kind);
  return () => {
    const refused = unopenable();
    if (refused)
      return (
        <Panel margin={[0, panelInset, panelInset, panelInset]}>
          <Empty icon="file" title={t("magpie-unopenable-title", { name: basename(refused) })} detail={t("magpie-unopenable-body")} />
        </Panel>
      );
    if (kind() === "image") return <PhotoView item={open as () => Item} />;
    if (kind() === "video") return <VideoView item={open as () => Item} />;
    if (kind() === "audio") return <SongView />;
    if (kind() === "document") return <DocumentView item={open as () => Item} />;
    if (kind() === "font") return <FontView item={open as () => Item} />;
    return <Library />;
  };
}

function Window() {
  const before = restored<Kept>();
  followFiles();
  followKeys();
  followPointer();
  runSlideshow();
  followSongs();
  if (before) void bringBack(before);
  followLaunches();
  keep(kept);
  return (
    <view class="size-full flex-col text-text" onLayout={followSize} onMove={stir} onFiles={{ drop: dropFiles }}>
      <Backdrop />
      <view class="grow flex-col min-h-0" style={() => ({ padding: [windowFullscreen() || small() ? 0 : HEADER, 0, 0, 0] })}>
        <View />
      </view>
      {() => !small() && <Header />}
    </view>
  );
}

render(() => (
  <WindowFrame>
    {withScheme(
      () => (windowFullscreen() ? "dark" : scheme()),
      () => (
        <Window />
      ),
    )}
  </WindowFrame>
));
