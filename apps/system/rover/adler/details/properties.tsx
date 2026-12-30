import { feed, onCleanup, post } from "@lantharos/adler";
import { bytes, Button, Dialog, Icon, Spinner, Switch, t } from "@luft/kontur";
import { DefaultApp } from "../connections/apps.tsx";
import { Art } from "../listing/art.tsx";
import { kind, label, type Browser, type Entry, type Place } from "../model.ts";
import type { Text } from "../preview/text/reading.tsx";
import { Attribute } from "./attribute.tsx";
import { Contents, overview } from "./overview.tsx";

interface Totals {
  bytes: number;
  files: number;
  folders: number;
  done: boolean;
}

const measurement = feed<[number, Totals]>("rover.measurement");
let serial = 0;
function MeasuredSize({ entries }: { entries: Entry[] }) {
  if (!entries.every((entry) => entry.uri.startsWith("file:") && !entry.locked)) return null;
  const token = ++serial;
  post("rover.measure", [token, entries.map((entry) => entry.uri)]);
  onCleanup(() => post("rover.measure", null));
  return () => {
    const result = measurement();
    const total = result?.[0] === token ? result[1] : undefined;
    return (
      <view class="items-center gap-2">
        {!total?.done && <Spinner />}
        <view class="grow min-w-0 flex-col">
          <Attribute
            name={t("rover-properties-size")}
            value={
              total
                ? t(total.folders ? "rover-properties-contents-folders" : "rover-properties-contents", {
                    size: bytes(total.bytes),
                    files: total.files,
                    folders: total.folders,
                  })
                : t("rover-properties-measuring")
            }
          />
        </view>
      </view>
    );
  };
}

export function Multiple({ app, entries }: { app: Browser; entries: Entry[] }) {
  const group = overview(entries);
  const parents = new Set(entries.map((entry) => entry.uri.slice(0, entry.uri.lastIndexOf("/"))));
  const parent = app.current();
  return (
    <Dialog
      title={t("rover-properties-items", { count: entries.length })}
      onClose={app.close}
      actions={<Button label={t("rover-properties-done")} onClick={app.close} />}
    >
      <Attribute name={t("rover-properties-kind")} value={group.summary} />
      {entries.every((entry) => entry.uri.startsWith("file:") && !entry.locked) ? (
        <MeasuredSize entries={entries} />
      ) : (
        group.size && <Attribute name={t("rover-properties-size")} value={group.size} />
      )}
      {parent && (
        <Attribute
          name={t("rover-properties-location")}
          value={parents.size > 1 ? t("rover-properties-several-folders") : label(parent)}
        />
      )}
      <Contents types={group.types} />
    </Dialog>
  );
}

export function Drive({ app, drive }: { app: Browser; drive: Place }) {
  const usage = feed<[string, string, [string, string, string] | null]>("rover.usage");
  post("rover.usage", drive.uri);
  return (
    <Dialog
      title={drive.uri === "file:///" ? label(drive) : drive.name}
      onClose={app.close}
      actions={
        <>
          <Button
            label={t("rover-free-up-space")}
            onClick={() => {
              app.close();
              post("rover.space", drive.uri);
            }}
          />
          <Button label={t("rover-properties-done")} onClick={app.close} />
        </>
      }
    >
      <view class="justify-center">
        <Icon name={drive.icon} size={58} />
      </view>
      <Attribute name={t("rover-properties-kind")} value={t("rover-properties-kind-drive")} />

      {() => {
        const result = usage();
        if (result?.[0] !== drive.uri) return <Spinner />;
        const [, location, space] = result;
        return (
          <view class="flex-col gap-2">
            <Attribute name={t("rover-properties-location")} value={location} />
            {space && (
              <Attribute
                name={t("rover-properties-size")}
                value={t("rover-properties-drive-size", { used: space[0], total: space[2] })}
              />
            )}
            {space && <Attribute name={t("rover-properties-free")} value={space[1]} />}
          </view>
        );
      }}
    </Dialog>
  );
}

export type InspectionResult = [string, boolean, Metadata | null, string | null];
interface Metadata {
  accessed: string | null;
  allowed: boolean | null;
  dimensions: [number, number] | null;
  location: string;
  identity: string | null;
  owner: string | null;
  group: string | null;
  mode: string | null;
  target: string | null;
  created: string | null;
  modified: string | null;
  text: Text | null;
}

export function Properties({ app: browser, entry }: { app: Browser; entry: Entry }) {
  const result = feed<InspectionResult>("rover.metadata");
  const localChild = () =>
    browser.selected()?.uri === entry.uri || browser.folder()?.entries.some((item) => item.uri === entry.uri);
  post("rover.inspect", [entry.uri, false, false]);
  return (
    <Dialog
      title={entry.name}
      onClose={browser.close}
      actions={
        <>
          <Button label={t("ui-dialog-done")} onClick={browser.close} />
          {!browser.inTrash() && (
            <Button
              label={t("rover-open")}
              onClick={() => {
                browser.close();
                browser.activate(entry);
              }}
              primary
            />
          )}
        </>
      }
    >
      {() => {
        const data = result();
        if (!data || data[0] !== entry.uri || data[1]) return <Spinner />;
        const [, , info, error] = data;
        if (!info) return <view class="text-body text-muted">{error}</view>;
        return (
          <view class="flex-col gap-2">
            <view class="justify-center">
              <Art app={browser} entry={entry} height={82} size={52} />
            </view>
            <view class="text-body text-muted text-center truncate">{info.location}</view>
            <Attribute name={t("rover-properties-kind")} value={kind(entry)} />
            {entry.directory && <MeasuredSize entries={[entry]} />}
            {info.dimensions && (
              <Attribute
                name={t("rover-properties-dimensions")}
                value={t("rover-properties-pixels", {
                  width: String(info.dimensions[0]),
                  height: String(info.dimensions[1]),
                })}
              />
            )}
            {!entry.directory && entry.size && (
              <Attribute
                name={t("rover-properties-size")}
                value={t("rover-properties-file-size", { size: entry.size, bytes: entry.bytes })}
              />
            )}
            {info.target && <Attribute name={t("rover-properties-points-to")} value={info.target} />}
            {info.created && <Attribute name={t("rover-properties-created")} value={info.created} />}
            {info.modified && <Attribute name={t("rover-properties-modified")} value={info.modified} />}
            {info.accessed && <Attribute name={t("rover-properties-opened")} value={info.accessed} />}
            {!entry.directory && !entry.locked && !browser.virtual() && entry.uri.startsWith("file:") && (
              <DefaultApp uri={entry.uri} closeProperties={browser.close} />
            )}
            {info.allowed !== null && info.identity && !browser.virtual() && localChild() && (
              <view class="items-center gap-2">
                <view class="grow text-caption">{t("rover-properties-allow-running")}</view>
                <Switch
                  label={t("rover-properties-allow-running")}
                  checked={info.allowed}
                  onChange={(value) => post("rover.allow", [entry.uri, info.identity, value])}
                />
              </view>
            )}
            {info.owner && (
              <Attribute
                name={t("rover-properties-owner")}
                value={
                  info.group ? t("rover-properties-owner-value", { owner: info.owner, group: info.group }) : info.owner
                }
              />
            )}
            {info.mode &&
              (info.identity && !browser.virtual() && localChild() ? (
                <Button
                  label={t("rover-properties-permissions") + " · " + info.mode}
                  onClick={() =>
                    browser.ask({ type: "permissions", entry, mode: parseInt(info.mode!, 8), identity: info.identity! })
                  }
                />
              ) : (
                <Attribute name={t("rover-properties-permissions")} value={info.mode} />
              ))}
          </view>
        );
      }}
    </Dialog>
  );
}
