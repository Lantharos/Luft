import type { Accessor } from "@lantharos/adler";
import type { Entry } from "../commands.ts";
import { CloudMark } from "../connections/index.ts";
import type { Browser } from "../model.ts";
import { Art } from "./art/entry.tsx";
import { Cells, type fields } from "./fields.tsx";
import { EntryName } from "./name.tsx";

export function Row({ entry, app, layout }: { entry: Entry; app?: Browser; layout: ReturnType<typeof fields> }) {
  return (
    <view class="w-full px-2.5 items-center gap-2.5">
      <view class="size-[26px] shrink-0 items-center justify-center">
        <Art entry={entry} size={21} height={26} />
      </view>
      <EntryName app={app} entry={entry}>
        {() => <view class="text-body text-text truncate-middle grow w-0 min-w-0">{entry.name}</view>}
      </EntryName>
      <CloudMark entry={entry} />
      <Cells entry={entry} fields={layout} />
    </view>
  );
}

export function Tile({ entry, app, size }: { entry: Entry; app?: Browser; size: Accessor<number> }) {
  return (
    <view class="flex-col w-full px-1.5 gap-1.5">
      {() => (
        <view class="items-center justify-center" style={{ height: size() + 6 }}>
          <Art grid entry={entry} size={Math.round(size() * 0.9)} height={size() + 6} />
        </view>
      )}
      <view class="items-center justify-center gap-1.5">
        <EntryName app={app} entry={entry}>
          {() => <view class="w-full min-w-0 text-center text-body text-text truncate-middle">{entry.name}</view>}
        </EntryName>
        <CloudMark entry={entry} />
      </view>
    </view>
  );
}
