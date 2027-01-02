import { Empty, Icon, Loading, t } from "@lantharos/kontur";
import type { Item } from "../commands.ts";
import { fileItems } from "../shell/files.ts";
import { stem, uriOf } from "../shell/kinds.ts";
import { view } from "../shell/viewer.ts";
import { Grid, PAD } from "./grid.tsx";
import { lasting, matches, query } from "./section.ts";
import { shelf } from "./shelf.ts";
import { largeThumbnail } from "./thumbnails.ts";

/** How tall a sheet of A4 is for its width. */
const SHEET = 1.415;
const TITLE = 20;
const place = { offset: 0 };

const documents = shelf("documents", ({ files }) => files, (a, b) => b.modified - a.modified);
const found = lasting(() => documents.items().filter(({ name }) => matches(name)));

/** The first page of a document, in its own shape. */
function Sheet({ item, width }: { item: Item; width: () => number }) {
  const look = largeThumbnail(item);
  return () => {
    const src = look();
    return (
      <view
        class="items-center justify-center overflow-hidden"
        style={() => ({
          width: width(),
          height: width() * SHEET,
          radius: 6,
          background: "#ffffff",
          boxShadow: { y: 2, blur: 9, color: "#00000038" },
        })}
      >
        {src ? <image class="size-full" src={src} /> : src === null && <Icon name="file" size={28} color="#8a8a8a" />}
      </view>
    );
  };
}

export function Documents() {
  return (
    <Grid
      label={t("magpie-place-documents")}
      items={found}
      by={({ path }) => path}
      name={({ name }) => stem(name)}
      open={(item) => view(item, found)}
      wide={200}
      tall={(width) => width * SHEET + PAD + TITLE}
      place={place}
      menu={([item]) => (item ? [fileItems(item)] : [])}
      item={({ path }) => ({ givesFiles: () => ({ uris: [uriOf(path)] }) })}
      empty={() =>
        documents.complete() ? (
          <Empty icon="file" title={t(query() ? "magpie-search-nothing" : "magpie-gallery-empty")} />
        ) : (
          <Loading label={t("magpie-place-documents")} />
        )
      }
    >
      {(item, width) => (
        <>
          <view class="shrink-0">{() => <Sheet item={item()} width={width} />}</view>
          <view class="text-body font-medium truncate px-0.5">{() => stem(item().name)}</view>
        </>
      )}
    </Grid>
  );
}
