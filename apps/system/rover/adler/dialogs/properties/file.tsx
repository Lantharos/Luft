import { feed, post } from "@lantharos/adler/shell";
import { Button, bytes, Dialog, NavTile, Spinner, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { defaultAppTile } from "../../connections/apps.tsx";
import { path } from "../../connections/state.tsx";
import { Art } from "../../listing/art.tsx";
import { isPlace, kind, type Browser, type Entry } from "../../model.ts";
import type { Text } from "../../preview/text/reading.tsx";
import { Hero } from "./hero.tsx";
import { measurable, measured } from "./measured.ts";
import { Moments, type Times } from "./moments.tsx";
import { RightsTile } from "./rights.tsx";

/** Below this, the size already says how many bytes there are. */
const ROUNDED = 1000;

export type InspectionResult = [string, boolean, Metadata | null, string | null];
interface Metadata extends Times {
  allowed: boolean | null;
  dimensions: [number, number] | null;
  location: string;
  identity: string | null;
  owner: string | null;
  group: string | null;
  mode: number | null;
  target: string | null;
  text: Text | null;
}

const metadata = feed<InspectionResult>("rover.metadata");

function Size({ app, entry, info }: { app: Browser; entry: Entry; info: Metadata }) {
  const art = <Art grid app={app} entry={entry} height={124} size={108} />;
  if (entry.directory) {
    const totals = measurable([entry]) ? measured([entry]) : undefined;
    return (
      <Hero
        art={art}
        figure={totals ? () => bytes(totals()?.bytes ?? 0) : kind(entry)}
        busy={totals && (() => !totals()?.done)}
        details={[
          totals &&
            (() => {
              const { files = 0, folders = 0 } = totals() ?? {};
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
function placeOf(app: Browser, entry: Entry) {
  const folder = entry.uri.slice(0, entry.uri.lastIndexOf("/"));
  if (entry.original) return { text: entry.original };
  if (!isPlace(folder)) return;
  if (!folder.startsWith("file:")) return { text: decodeURIComponent(folder), folder };
  const full = path({ uri: folder });
  const home = path(app.places()?.find((place) => place.icon === "user-home") ?? { uri: "" });
  const inside = home && (full === home || full.startsWith(home + "/"));
  return { text: inside ? "~" + full.slice(home.length) : full || "/", folder };
}

function Facts({ app, entry, info }: { app: Browser; entry: Entry; info: Metadata }) {
  const local = isPlace(entry.uri) && !app.virtual() && !entry.locked;
  const own =
    !app.virtual() && (app.selected()?.uri === entry.uri || app.entries().some((item) => item.uri === entry.uri));
  const identity = own ? info.identity : null;
  const place = placeOf(app, entry);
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
            onChange={(allow) => post("rover.allow", [entry.uri, identity, allow])}
          />
        ),
      ]}
    </Tiles>
  );
}

export function File({ app, entry }: { app: Browser; entry: Entry }) {
  post("rover.inspect", [entry.uri, false, false]);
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
        const result = metadata();
        if (!result || result[0] !== entry.uri || result[1])
          return (
            <view class="h-40 items-center justify-center">
              <Spinner />
            </view>
          );
        const [, , info, error] = result;
        if (!info) return <view class="text-body text-muted">{error}</view>;
        return (
          <view class="flex-col gap-4">
            <Size app={app} entry={entry} info={info} />
            <view class="flex-col gap-2">
              <Moments times={info} />
              <Facts app={app} entry={entry} info={info} />
            </view>
          </view>
        );
      }}
    </Dialog>
  );
}
