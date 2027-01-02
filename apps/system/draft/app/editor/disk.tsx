import { Button, t } from "@lantharos/kontur";
import { keepMine, reload } from "../commands.ts";
import { save } from "../workspace/saving.tsx";
import type { Open, Tab } from "../workspace/tabs.ts";

/** Says that something else changed or deleted the file, above its text. */
export function DiskBar({ tab, open }: { tab: Tab; open: Open }) {
  const { document, file } = open;
  return () => {
    const { disk } = file();
    if (disk === "current") return null;
    const changed = disk === "changed";
    return (
      <view
        class="shrink-0 items-center gap-2 m-2 mb-0 pl-3.5 pr-1.5 py-1.5 rounded-row bg-raised"
        accessibility={{ role: "group", label: t(changed ? "draft-disk-changed" : "draft-disk-deleted") }}
      >
        <view class="grow min-w-0 text-body truncate">
          {t(changed ? "draft-disk-changed" : "draft-disk-deleted")}
        </view>
        {changed ? (
          <>
            <Button label={t("draft-disk-keep")} onClick={() => keepMine(document.id)} />
            <Button label={t("draft-disk-reload")} primary onClick={() => reload(document.id)} />
          </>
        ) : (
          <Button label={t("draft-disk-save-again")} primary onClick={async () => void (await save(tab))} />
        )}
      </view>
    );
  };
}
