import { createMemo } from "@lantharos/adler";
import { Button, IconButton, Scroll, t } from "@lantharos/kontur";
import { places, type Entry, type Place } from "../commands.ts";
import { OpenWith } from "../connections/apps.tsx";
import { isPlace, kind, label, when } from "../folder/entries.ts";
import { Art } from "../listing/art/entry.tsx";
import type { Browser } from "../model.ts";
import { Details, loadSnippet, Snippet } from "../preview/text/snippet.tsx";
import { Attribute } from "./attribute.tsx";
import { Contents, Cover, overview } from "./overview.tsx";

const PICTURE = 150;

type Model = Pick<Browser, "files" | "current" | "selectedEntries" | "inspect"> & {
  folder: () => { path: Place[] } | undefined;
};

function One({ app, entry, folder }: { app: Browser | Model; entry: Entry; folder: Place }) {
  const snippet = loadSnippet(entry);
  const readable = !entry.directory && !entry.locked;
  const browser = "recover" in app ? app : undefined;
  return (
    <>
      <view
        class="items-center"
        style={{ height: PICTURE }}
        onClick={readable ? () => app.inspect(true) : undefined}
        accessibility={readable ? { role: "button", label: t("rover-menu-quick-look") } : undefined}
      >
        <Snippet data={snippet}>
          <Art grid entry={entry} height={PICTURE} size={108} />
        </Snippet>
      </view>
      <Title title={entry.name} detail={kind(entry)} />
      {browser && (
        <view class="items-center gap-1">
          {!browser.inTrash() && <Button label={t("rover-open")} onClick={() => browser.activate(entry)} />}
          {readable && <IconButton label={t("rover-menu-quick-look")} icon="eye" onClick={() => app.inspect(true)} />}
          <IconButton label={t("rover-menu-properties")} icon="info" onClick={() => app.inspect(false)} />
        </view>
      )}
      <view class="flex-col gap-2.5">
        {entry.size && <Attribute name={t("rover-details-size")} value={entry.size} />}
        <Details data={snippet} Row={Attribute} />
        {entry.timestamp > 0 && <Attribute name={t("rover-sort-modified")} value={when(entry.timestamp)} />}
        <Attribute name={t("rover-details-where")} value={entry.original ?? label(folder)} />
      </view>
      {browser && readable && !browser.inTrash() && isPlace(entry.uri) && <OpenWith app={browser} entry={entry} />}
    </>
  );
}

function Several({ app, entries, folder }: { app: Browser | Model; entries: Entry[]; folder?: Place }) {
  const { photos, types, size, summary } = overview(entries);
  const icon = folder ? (places().find((place) => place.uri === folder.uri)?.icon ?? folder.icon) : "files";
  const browser = "recover" in app ? app : undefined;
  return (
    <>
      <view class="items-center" style={{ height: PICTURE }}>
        <Cover photos={photos} icon={icon} samples={entries.filter((entry) => !entry.directory).slice(0, 3)} />
      </view>
      {folder ? (
        <Title title={label(folder)} detail={entries.length > 0 && (size ? `${summary} · ${size}` : summary)} />
      ) : (
        <Title
          title={t("rover-chooser-selected", { count: entries.length })}
          detail={size ? `${summary} · ${size}` : summary}
        />
      )}
      {browser && !folder && (
        <view class="items-center gap-1">
          {!browser.inTrash() && <Button label={t("ui-edit-copy")} onClick={() => browser.copy(false)} />}
          <IconButton label={t("rover-menu-properties")} icon="info" onClick={() => app.inspect(false)} />
        </view>
      )}
      {types.length > 0 && <Contents types={types} />}
    </>
  );
}

function Title({ title, detail }: { title: string; detail: string | false }) {
  return (
    <view class="flex-col gap-0.5">
      <view class="text-label font-semibold truncate-middle">{title}</view>
      {detail && <view class="text-body text-muted truncate">{detail}</view>}
    </view>
  );
}

/** What’s selected, or the folder itself while nothing is. */
export function DetailsPane({ app }: { app: Browser | Model }) {
  const folder = createMemo(app.current);
  return (
    <view class="flex-col w-[264px] mt-1 mr-3 mb-3 rounded-group bg-raised overflow-hidden">
      <Scroll>
        {() => {
          const here = folder();
          if (!here) return;
          const selected = app.selectedEntries();
          return (
            <view class="flex-col gap-4 px-4 pt-2.5 pb-4">
              {selected.length === 1 ? (
                <One app={app} entry={selected[0]!} folder={here} />
              ) : selected.length ? (
                <Several app={app} entries={selected} />
              ) : (
                () => <Several app={app} entries={app.files()} folder={here} />
              )}
            </view>
          );
        }}
      </Scroll>
    </view>
  );
}
