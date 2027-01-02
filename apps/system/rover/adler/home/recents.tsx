import { createSignal, onCleanup } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { colors, createContextMenu, Icon, t } from "@lantharos/kontur";
import { Art } from "../listing/art.tsx";
import { when, type Browser, type Entry } from "../model.ts";
import { isPhoto } from "../preview/pictures/shapes.ts";
import { thumbnail } from "../preview/pictures/thumbnails.ts";

const GAP = 12;
const CARD = 164;

const recents = feed<Entry[]>("rover.recents");
const parent = (uri: string) => uri.slice(0, uri.lastIndexOf("/"));

function Recent({ app, entry, width, height }: { app: Browser; entry: Entry; width: number; height: number }) {
  const { onMenu, menu } = createContextMenu(() => [
    [
      { label: t("rover-open"), icon: "external-link", onClick: () => app.activate(entry) },
      {
        label: t("rover-menu-show-in-folder"),
        icon: "folder-open",
        onClick: () => app.revealIn(parent(entry.uri), entry.uri),
      },
    ],
  ]);
  const picture = isPhoto(entry) ? thumbnail(entry, true) : undefined;
  return (
    <view
      class="flex-col gap-2 shrink-0 group"
      style={{ width }}
      accessibility={{ role: "button", label: entry.name }}
      onClick={() => app.activate(entry)}
      onMenu={onMenu}
      givesFiles={() => ({ uris: [entry.uri] })}
    >
      <view
        focusRing
        class="items-center justify-center rounded-row bg-raised overflow-hidden"
        style={{ height, groupHover: { background: colors.hover } }}
      >
        {() => {
          const src = picture?.();
          return src ? (
            <image class="size-full" src={src} fit="cover" style={{ radius: 12 }} />
          ) : (
            <Art entry={entry} app={app} size={44} height={height - 24} />
          );
        }}
      </view>
      <view class="flex-col gap-0.5 px-1">
        <view class="text-body truncate-middle">{entry.name}</view>
        <view class="text-caption text-muted truncate">{when(entry.timestamp)}</view>
      </view>
      {menu}
    </view>
  );
}

/** The files used last, as many as fit beside each other. */
export function Recents({ app }: { app: Browser }) {
  post("rover.recents", true);
  onCleanup(() => post("rover.recents", false));
  const [width, resize] = createSignal(0);
  return () =>
    !!recents()?.length && (
      <view class="flex-col gap-2.5 pt-1 pb-5" onLayout={resize}>
        <view>
          <view
            class="items-center gap-1 rounded-small px-1.5 h-8 hover:bg-hover"
            style={{ margin: [0, 0, 0, -6] }}
            accessibility={{ role: "button", label: t("rover-place-recent") }}
            onClick={() => app.visit("recent:///")}
          >
            <view class="text-label font-semibold">{t("rover-place-recent")}</view>
            <Icon name="chevron-right" size={15} color={colors.muted} />
          </view>
        </view>
        <view style={{ gap: GAP }}>
          {() => {
            if (!width()) return;
            const count = Math.max(2, Math.round(width() / CARD));
            const each = Math.floor((width() - GAP * (count - 1)) / count);
            return recents()!
              .slice(0, count)
              .map((entry) => <Recent app={app} entry={entry} width={each} height={Math.round(each * 0.68)} />);
          }}
        </view>
      </view>
    );
}
