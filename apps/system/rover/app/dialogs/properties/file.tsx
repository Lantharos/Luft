import { createResource, createSignal } from "@lantharos/adler";
import { Button, bytes, Dialog, NavTile, Spinner, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { allowProgram, inspect, places, type Entry, type Metadata } from "../../commands.ts";
import { defaultAppTile } from "../../connections/apps.tsx";
import { path, isPlace, kind } from "../../folder/entries.ts";
import { Art } from "../../listing/art/entry.tsx";
import type { Browser } from "../../model.ts";
import { Hero } from "./hero.tsx";
import { measurable, measured } from "./measured.ts";
import { Moments } from "./moments.tsx";
import { RightsTile } from "./rights.tsx";

/** Below this, the size already says how many bytes there are. */
const ROUNDED = 1000;

function Size({ entry, info }: { entry: Entry; info: Metadata }) {
  const art = <Art grid entry={entry} height={124} size={108} />;
  if (entry.directory) {
    const inside = measurable([entry]) ? measured([entry]) : undefined;
    return (
      <Hero
        art={art}
        figure={inside ? () => bytes(inside.totals()?.bytes ?? 0) : kind(entry)}
        busy={inside && (() => !inside.done())}
        details={[
          inside &&
            (() => {
              const { files = 0, folders = 0 } = inside.totals() ?? {};
              return t(folders ? "rover-properties-inside" : "rover-properties-kind-files", { files, folders });
            }),
        ]}
      />
    );
  }
  const shape = info.dimensions && {
    width: String(info.dimensions[0]),
    height: String(info.dimensions[1]),
  };
  return (
    <Hero
      art={art}
      figure={entry.size ?? kind(entry)}
      details={[
        entry.size && kind(entry),
        shape && t("rover-properties-pixels", shape),
        entry.bytes >= ROUNDED && t("rover-properties-bytes", { bytes: entry.bytes }),
      ]}
    />
  );
}

/** Where a file is, with your home folder left out. */
function placeOf(entry: Entry) {
  const folder = entry.uri.slice(0, entry.uri.lastIndexOf("/"));
  if (entry.original) return { text: entry.original };
  if (!isPlace(folder)) return;
  if (!folder.startsWith("file:")) return { text: decodeURIComponent(folder), folder };
  const full = path({ uri: folder });
  const home = path(places().find((place) => place.icon === "user-home") ?? { uri: "" });
  const inside = home && (full === home || full.startsWith(home + "/"));
  return { text: inside ? "~" + full.slice(home.length) : full || "/", folder };
}

interface FactsProps {
  app: Browser;
  entry: Entry;
  info: Metadata;
  update: (info: Metadata) => void;
}

function Facts({ app, entry, info, update }: FactsProps) {
  const local = isPlace(entry.uri) && !app.virtual() && !entry.locked;
  const own =
    !app.virtual() && (app.selected()?.uri === entry.uri || app.entries().some((item) => item.uri === entry.uri));
  const identity = own ? info.identity : null;
  const place = placeOf(entry);
  const opensWith = local && !entry.directory ? defaultAppTile(entry.uri) : undefined;
  return () => (
    <Tiles fill>
      {[
        opensWith?.(),
        info.mode !== null && !app.inTrash() && (
          <RightsTile
            mode={info.mode}
            onClick={() =>
              app.ask({ type: "permissions", entry, mode: info.mode!, identity, owner: info.owner, group: info.group })
            }
          />
        ),
        place && (
          <NavTile
            icon="folder"
            label={t("rover-details-where")}
            value={<view class="truncate-middle">{place.text}</view>}
            onClick={
              place.folder && place.folder !== app.location()
                ? () => {
                    app.close();
                    app.revealIn(place.folder!, entry.uri);
                  }
                : undefined
            }
          />
        ),
        info.target && (
          <NavTile
            icon="link"
            label={t("rover-properties-points-to")}
            value={<view class="truncate-middle">{info.target}</view>}
          />
        ),
        info.allowed !== null && identity && (
          <ToggleTile
            icon="play"
            label={t("rover-properties-allow-running")}
            checked={() => info.allowed!}
            onChange={async (allowed) => update(await allowProgram(entry.uri, identity, allowed))}
          />
        ),
      ]}
    </Tiles>
  );
}

export function File({ app, entry }: { app: Browser; entry: Entry }) {
  const metadata = createResource(
    () => entry.uri,
    (uri) => inspect(uri, false, false),
  );
  const [changed, change] = createSignal<Metadata | undefined>(undefined);
  return (
    <Dialog
      size="medium"
      title={entry.name}
      onClose={app.close}
      actions={
        !app.inTrash() && (
          <Button
            primary
            label={t("rover-open")}
            onClick={() => {
              app.close();
              app.activate(entry);
            }}
          />
        )
      }
    >
      {() => {
        const error = metadata.error();
        if (error) return <view class="text-body text-muted">{error.message}</view>;
        const info = changed() ?? metadata();
        if (!info)
          return (
            <view class="h-40 items-center justify-center">
              <Spinner />
            </view>
          );
        return (
          <view class="flex-col gap-4">
            <Size entry={entry} info={info} />
            <view class="flex-col gap-2">
              <Moments times={info} />
              <Facts app={app} entry={entry} info={info} update={change} />
            </view>
          </view>
        );
      }}
    </Dialog>
  );
}
