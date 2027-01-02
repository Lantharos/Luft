import { createSignal, untrack } from "@lantharos/adler";
import { bytes, Button, Checkbox, colors, Dialog, t } from "@lantharos/kontur";
import { uri } from "../connections/state.tsx";
import type { ConflictItem, Job, Resolution } from "../files/jobs.ts";
import { Art, type Drawn } from "../listing/art.tsx";
import { when, type Browser } from "../model.ts";

const PICTURE = 116;

interface SideProps {
  app: Browser;
  item: ConflictItem;
  heading: string;
  newer: boolean;
}

function Side({ app, item, heading, newer }: SideProps) {
  const entry: Drawn = {
    uri: uri(item.path),
    name: item.name,
    mimeType: item.mimeType,
    timestamp: item.modified ?? 0,
    directory: item.isDir,
    icon: item.isDir ? "folder" : "text-x-generic",
  };
  return (
    <view class="grow w-0 flex-col gap-3 rounded-group bg-raised p-3.5">
      <view class="items-center justify-center" style={{ height: PICTURE }}>
        <Art grid app={app} entry={entry} size={92} height={PICTURE} />
      </view>
      <view class="flex-col gap-0.5">
        <view class="text-body font-medium truncate">{heading}</view>
        <view class="text-caption text-muted truncate">
          {t("rover-conflict-in", { folder: item.path.split("/").at(-2) || "/" })}
        </view>
      </view>
      <view class="items-center justify-between gap-2 text-caption">
        <view class="truncate font-medium" style={{ color: newer ? colors.accent : colors.soft }}>
          {item.modified ? when(item.modified) : t("rover-conflict-modified-unknown")}
        </view>
        <view class="shrink-0 text-muted tabular-nums">{bytes(item.size)}</view>
      </view>
    </view>
  );
}

export function Conflict({ app, job }: { app: Browser; job: Job }) {
  const { opType, conflict } = untrack(job.transfer)!;
  const { source, target } = conflict!;
  const merge = source.isDir && target.isDir;
  const [apply, toggle] = createSignal(false);
  const resolve = (resolution: Resolution) => job.resolve(resolution, apply());
  const changed = (item: ConflictItem) => item.modified ?? 0;
  return (
    <Dialog
      size="medium"
      title={t("rover-conflict-title", { kind: merge ? "folder" : "item", name: target.name })}
      onClose={job.cancel}
      actions={
        <>
          <Button label={t("rover-conflict-stop")} onClick={job.cancel} />
          <view class="grow" />
          <Button label={t("rover-conflict-skip")} onClick={() => resolve("skip")} />
          <Button label={t("rover-conflict-keep-both")} onClick={() => resolve("keepBoth")} />
          <Button
            label={t(merge ? "rover-conflict-merge" : "rover-conflict-replace")}
            primary
            destructive={!merge}
            onClick={() => resolve(merge ? "merge" : "replace")}
          />
        </>
      }
    >
      <view class="text-body text-muted">
        {t(merge ? "rover-conflict-merge-description" : "rover-conflict-replace-description")}
      </view>
      <view class="gap-2">
        <Side
          app={app}
          item={target}
          heading={t("rover-conflict-existing")}
          newer={changed(target) > changed(source)}
        />
        <Side
          app={app}
          item={source}
          heading={t(opType === "Move" ? "rover-conflict-moving" : "rover-conflict-copying")}
          newer={changed(source) > changed(target)}
        />
      </view>
      <Checkbox label={t("rover-conflict-apply-to-all")} checked={apply} onChange={toggle} />
    </Dialog>
  );
}
