import { open } from "@lantharos/adler";
import { Button, t } from "@luft/porcelain";
import { combined, type Item } from "../catalog.ts";
import type { Product } from "./data.ts";

export function Release({ page, show }: { page: Product; show: (item: Item) => void }) {
  const next = page.replacedBy;
  const source = page.provenance;
  const built = source?.origin === "github-actions";
  const repository = source?.repository;
  const commit = source?.commit?.slice(0, 7);
  const notes = page.notes?.trim();
  return (
    <>
      {next ? (
        <view class="items-center gap-3">
          <view class="flex-col gap-1 grow min-w-0">
            <view class="font-semibold">{t("app-replaced", { name: next.app.name })}</view>
            {next.note && <view class="text-sm text-muted">{next.note}</view>}
          </view>
          <Button label={t("app-replaced-open", { name: next.app.name })} onClick={() => show(combined([], [next.app])[0]!)} />
        </view>
      ) : (
        page.withdrawn && <view class="text-muted">{t("app-withdrawn")}</view>
      )}
      {page.needsLuft && (
        <view class="text-muted">
          {t(page.version ? "app-newest-needs-luft" : "app-needs-luft", { version: page.needsLuft })}
        </view>
      )}
      {page.endedChannel && page.channel && (
        <view class="text-muted">{t("app-channel-ended", { ended: page.endedChannel, channel: page.channel })}</view>
      )}
      {notes && page.version && (
        <view class="flex-col gap-2">
          <view class="font-semibold text-lg">{t("app-whats-new", { version: page.version })}</view>
          <view class="text-[15px]">{notes}</view>
        </view>
      )}
      {source && (
        <view class="flex-col gap-2">
          <view class="font-semibold text-lg">{t("app-provenance")}</view>
          <view>{t(built ? "app-provenance-built" : "app-provenance-uploaded")}</view>
          <view class="text-sm text-muted">
            {!built
              ? t("app-provenance-uploaded-description")
              : !repository
                ? t("app-provenance-built-description")
                : commit
                  ? t("app-provenance-built-commit", { repository, commit })
                  : t("app-provenance-built-repository", { repository })}
          </view>
          <view class="gap-2">
            {repository && (
              <Button label={t("app-provenance-source")} onClick={() => open("https://github.com/" + repository)} />
            )}
            {built && source.run?.startsWith("https://") && (
              <Button label={t("app-provenance-run")} onClick={() => open(source.run!)} />
            )}
          </view>
        </view>
      )}
    </>
  );
}
