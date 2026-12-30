import { untrack } from "@lantharos/adler";
import { enter, Icon } from "@luft/kontur";
import type { Browser, Entry } from "../model.ts";
import { documentPage, folderSamples, thumbnail } from "../preview/pictures/thumbnails.ts";
import { FolderIcon } from "./folder.tsx";
import { classify, fileMark, fileTints, folderTint } from "./types.ts";

const photoShadow = { y: 2, blur: 5, color: "#00000024" };

/** What it takes to draw a file. */
type Drawn = Pick<Entry, "uri" | "name" | "mimeType" | "timestamp" | "directory" | "icon"> & Partial<Entry>;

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

export function SymbolArt({ entry, size, app, grid }: SymbolProps) {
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
