import { windowFullscreen, type Child } from "@lantharos/adler";
import { colors, IconButton, MenuButton, Segmented, t, WindowControls, WindowDragRegion } from "@lantharos/kontur";
import { looks, changeLooks } from "../commands.ts";
import { PageNumber } from "../document/pageNumber.tsx";
import type { Reader } from "../document/reader.ts";
import { reader } from "../document/view.tsx";
import { showFontDetails } from "../font/details.tsx";
import { font } from "../font/view.tsx";
import { detailed, showDetails } from "../photo/details.tsx";
import { viewport } from "../photo/view.tsx";
import { searching, SearchBar, startSearch } from "../library/search.tsx";
import { goTo, section } from "../library/section.ts";
import { songDocked } from "../library/view.tsx";
import { NowPlaying } from "../music/dock.tsx";
import { song } from "../music/player.ts";
import { titleOf } from "../music/queue.ts";
import { FLOATS } from "./dock.tsx";
import { chooseToBrowse } from "./files.ts";
import { controls } from "./fullscreen.ts";
import { basename, stem } from "./kinds.ts";
import { createMore } from "./menu.ts";
import { browsed, browse, close, group, open, siblings, standalone } from "./viewer.ts";

function Title({ children }: { children: Child }) {
  return <view class="grow min-w-0 truncate text-label font-semibold px-2">{children}</view>;
}

function Back({ onClick }: { onClick: () => void }) {
  return <IconButton icon="go-previous" size={16} label={t("magpie-header-back")} onClick={onClick} />;
}

function PhotoActions() {
  return (
    <>
      {() =>
        siblings().length > 1 && (
          <IconButton
            icon="gallery-horizontal-end"
            size={16}
            label={t("magpie-photo-strip")}
            selected={() => looks().strip}
            onClick={() => void changeLooks({ ...looks(), strip: !looks().strip })}
          />
        )
      }
      <IconButton
        icon="rotate-cw"
        size={16}
        label={t("magpie-photo-rotate-right")}
        disabled={() => !viewport()}
        onClick={() => viewport()!.turn(1)}
      />
      <IconButton
        icon="info"
        size={16}
        label={t("magpie-photo-details")}
        selected={detailed}
        onClick={() => showDetails(!detailed())}
      />
    </>
  );
}

function DocumentActions({ reader }: { reader: Reader }) {
  const { find, count } = reader;
  return (
    <>
      {count > 1 && <PageNumber reader={reader} />}
      <IconButton
        icon="search"
        size={16}
        label={t("magpie-document-find")}
        selected={find.open}
        onClick={() => (find.open() ? find.stop() : find.start())}
      />
    </>
  );
}

function title() {
  const item = open()!;
  if (group() === "audio") return song() && titleOf(song()!);
  if (item.kind === "font") return font()?.face().family ?? stem(item.name);
  return item.kind === "image" ? item.name : stem(item.name);
}

function OfFile() {
  const more = createMore();
  return (
    <>
      {() => !standalone() && <Back onClick={close} />}
      <Title>{() => open() && title()}</Title>
      {() => group() !== "audio" && <NowPlaying />}
      {() => open()?.kind === "image" && <PhotoActions />}
      {() => reader() && <DocumentActions reader={reader()!} />}
      {() =>
        font() && (
          <IconButton
            icon="info"
            size={16}
            label={t("magpie-font-details")}
            onClick={() => showFontDetails(font()!, open()!)}
          />
        )
      }
      <MenuButton icon="ellipsis" label={t("magpie-more")} groups={more} />
    </>
  );
}

function OfLibrary() {
  return () => {
    const folder = browsed();
    if (folder)
      return (
        <>
          <Back onClick={() => void browse(null)} />
          <Title>{basename(folder)}</Title>
        </>
      );
    return (
      <>
        {() =>
          searching() ? (
            <SearchBar />
          ) : (
            <Segmented
              label={t("magpie-library")}
              value={section}
              options={[
                ["pictures", t("magpie-place-pictures")],
                ["videos", t("magpie-place-videos")],
                ["music", t("magpie-place-music")],
                ["documents", t("magpie-place-documents")],
              ]}
              onChange={goTo}
            />
          )
        }
        <view class="grow" />
        {() => !songDocked() && <NowPlaying />}
        {() => !searching() && <IconButton icon="search" size={16} label={t("magpie-search")} onClick={startSearch} />}
        <IconButton icon="folder-open" size={16} label={t("magpie-open-folder")} onClick={() => void chooseToBrowse()} />
      </>
    );
  };
}

export const HEADER = 48;

/** The top of the window: what's shown, and what can be done with it. */
export function Header() {
  return (
    <view
      class="absolute items-center pl-2 pr-3 gap-1"
      style={() => ({
        height: HEADER,
        ...(windowFullscreen()
          ? {
              inset: [FLOATS, FLOATS, null, FLOATS],
              radius: 18,
              background: colors.popup,
              opacity: controls() ? 1 : 0,
              y: controls() ? 0 : -12,
              settle: "smooth",
            }
          : { inset: [0, 0, null, 0] }),
      })}
    >
      <WindowDragRegion />
      {() => (group() ? <OfFile /> : <OfLibrary />)}
      <WindowControls />
    </view>
  );
}
