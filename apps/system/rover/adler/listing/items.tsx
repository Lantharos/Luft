import { Folder } from "./folder";
import { EntryName } from "./name.tsx";
import { Art } from "../art.tsx";
import { CloudMark } from "../connections/index.tsx";
import type { Browser, Entry } from "../model.ts";
import { Cells, type fields } from "./fields.tsx";

export function Row({
  entry,
  app,
  layout,
}: {
  entry: Entry;
  app: Pick<Browser, "places">;
  layout: ReturnType<typeof fields>;
}) {
  return (
    <view class="w-full px-2.5 items-center gap-2.5">
      <view class="size-[26px] shrink-0 items-center justify-center">
        <Art entry={entry} app={app} size={21} height={26} />
      </view>
      <EntryName app={app} entry={entry}>
        {() => <view class="text-sm text-text truncate grow min-w-0">{entry.name}</view>}
      </EntryName>
      <CloudMark entry={entry} />
      <Cells entry={entry} fields={layout} />
    </view>
  );
}

export function Tile({ entry, app, size }: { entry: Entry; app: Pick<Browser, "places">; size: number }) {
  const dot = entry.directory ? -1 : entry.name.lastIndexOf(".");
  const stem = dot > 0 ? entry.name.slice(0, dot) : entry.name;
  return (
    <view class="flex-col w-full px-1.5 gap-1.5">
      <view class="items-center justify-center" style={{ height: size + 6 }}>
        {entry.directory ? (
          <Folder entry={entry} app={app} size={size * 0.9} />
        ) : (
          <Art entry={entry} app={app} size={size * 0.9} height={size + 6} />
        )}
      </view>
      <view class="items-center justify-center gap-1.5">
        <EntryName app={app} entry={entry}>
          {() => (
            <view class="w-full items-center justify-center min-w-0 text-sm text-text">
              <view class="min-w-0 truncate">{stem}</view>
              {dot > 0 && (
                <view class="shrink-0 truncate" style={{ maxWidth: "45%" }}>
                  {entry.name.slice(dot)}
                </view>
              )}
            </view>
          )}
        </EntryName>
        <CloudMark entry={entry} />
      </view>
    </view>
  );
}
