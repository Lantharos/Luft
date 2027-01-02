import { untrack } from "@lantharos/adler";
import { enter, Icon, t } from "@lantharos/kontur";
import type { Browser, Entry } from "../model.ts";
import { documentPage, folderSamples, thumbnail } from "../preview/pictures/thumbnails.ts";
import { FolderIcon } from "./folder.tsx";
import { Padlock } from "./padlock.tsx";
import { classify, fileColor, fileMark, fileTints, folderTint } from "./types.ts";

/** The smallest picture a padlock can still be made out on. */
const SMALLEST_BADGE = 40;
const photoShadow = { y: 2, blur: 5, color: "#00000024" };

/** What it takes to draw a file. */
export type Drawn = Pick<Entry, "uri" | "name" | "mimeType" | "timestamp" | "directory" | "icon"> & Partial<Entry>;

interface SymbolProps {
  entry: Drawn;
  size: number;
  app: Pick<Browser, "places">;
  grid?: boolean;
}

export function Art(props: SymbolProps & { height: number }) {
  const { entry, height } = props;
  const source = props.size < 48 && documentPage(entry) ? undefined : thumbnail(entry);
  const symbol = () => <SymbolArt {...props} />;
  if (!source) return symbol();
  const loading = untrack(source) === undefined;
  return () => {
    const src = source();
    return src ? (
      <image
        class="w-full"
        src={src}
        fit={height < 48 ? "cover" : "contain"}
        style={{
          height,
          radius: height < 48 ? 6 : 8,
          ...(loading ? enter(0, 0, 1, 140) : {}),
          iconShadow: height >= 100 ? photoShadow : undefined,
        }}
      />
    ) : (
      symbol()
    );
  };
}

export function SymbolArt(props: SymbolProps) {
  const { entry, size } = props;
  if (!entry.locked && (!entry.unlocked || size < SMALLEST_BADGE)) return <PlainArt {...props} />;
  if (size < SMALLEST_BADGE) return <Icon name="lock-keyhole" size={size} color={fileColor} />;
  return (
    <view class="relative shrink-0">
      <PlainArt {...props} />
      <view
        class="absolute"
        accessibility={{ role: "image", label: t(entry.unlocked ? "rover-lock-mark-open" : "rover-lock-mark") }}
        style={{ inset: [null, -size * 0.02, -size * 0.04, null] }}
      >
        <Padlock width={size * 0.4} locked={() => !entry.unlocked} />
      </view>
    </view>
  );
}

function PlainArt({ entry, size, app, grid }: SymbolProps) {
  const folder = app.places()?.find((place) => place.uri === entry.uri);
  const name = folder?.icon ?? entry.icon;
  if (entry.directory) {
    const samples = grid ? folderSamples(entry) : undefined;
    return (
      <FolderIcon
        name={name}
        size={size}
        color={folderTint(entry.look?.color)}
        stamp={entry.look?.icon}
        samples={samples}
      />
    );
  }
  const mark = fileMark(entry.name);
  return (
    <Icon
      name={entry.look?.icon ?? mark?.icon ?? name}
      size={size}
      color={mark?.color ?? fileTints[classify(false, entry.mimeType)]}
    />
  );
}
