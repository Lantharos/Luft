import { open } from "@lantharos/adler";
import { Button, colors, Icon, language, t } from "@luft/porcelain";
import { combined, type Item } from "../catalog.ts";
import type { Product } from "./data.ts";

interface ReleaseProps {
  page: Product;
  show: (item: Item) => void;
}

export function Availability({ page, show, installed }: ReleaseProps & { installed: boolean }) {
  const next = page.replacedBy;
  return (
    <>
      {next ? (
        <view class="items-center gap-3">
          <view class="flex-col gap-1 grow min-w-0">
            <view class="font-semibold">{t("app-replaced", { name: next.app.name })}</view>
            {next.note && <view class="text-sm text-muted">{next.note}</view>}
          </view>
          <Button
            label={t("app-replaced-open", { name: next.app.name })}
            onClick={() => show(combined([], [next.app])[0]!)}
          />
        </view>
      ) : (
        page.withdrawn && <view class="text-muted">{t("app-withdrawn")}</view>
      )}
      {page.needsLuft && (
        <view class="text-muted">
          {t(page.version ? "app-newest-needs-luft" : "app-needs-luft", { version: page.needsLuft })}
        </view>
      )}
      {!!page.needsReview?.length && (
        <view class="text-muted">
          {t("app-needs-review", {
            needs: new Intl.ListFormat(language, { type: "conjunction" }).format(
              page.needsReview.map((part) => t("extension-access-" + part + ".needs")),
            ),
          })}
        </view>
      )}
      {page.endedChannel && page.channel && (
        <view class="text-muted">
          {t("app-channel-ended", { ended: page.endedChannel, channel: page.channel })}
          {installed && " " + t("app-channel-keep-ended", { channel: page.channel })}
        </view>
      )}
    </>
  );
}

export function Release({ page, readText }: { page: Product; readText: (title: string, text: string) => void }) {
  const source = page.provenance;
  const built = source?.origin === "github-actions";
  const repository = source?.repository;
  const commit = source?.commit?.slice(0, 7);
  const notes = page.notes?.trim();
  const title = page.version && t("app-whats-new", { version: page.version });
  return (
    <>
      {notes &&
        title &&
        (notes.length > 160 || notes.includes("\n") ? (
          <view
            class="items-center gap-3 h-[56px] px-4 bg-raised rounded-[16px] hover:bg-hover active:bg-selected"
            accessibility={{ role: "button", label: title }}
            onClick={() => readText(title, notes)}
          >
            <view class="grow text-[15px] font-medium truncate">{title}</view>
            <Icon name="chevron-right" size={15} color={colors.muted} />
          </view>
        ) : (
          <view class="flex-col gap-2">
            <view class="text-[17px] font-semibold" accessibility={{ role: "heading" }}>
              {title}
            </view>
            <view class="text-[15px]">{notes}</view>
          </view>
        ))}
      {source && (
        <view class="flex-col gap-2.5">
          <view class="text-[17px] font-semibold pl-1.5" accessibility={{ role: "heading" }}>
            {t("app-provenance")}
          </view>
          <view class="flex-col gap-2 bg-raised rounded-[16px] p-4">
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
            {(repository || (built && source.run?.startsWith("https://"))) && (
              <view class="gap-2 flex-wrap">
                {repository && (
                  <Button label={t("app-provenance-source")} onClick={() => open("https://github.com/" + repository)} />
                )}
                {built && source.run?.startsWith("https://") && (
                  <Button label={t("app-provenance-run")} onClick={() => open(source.run!)} />
                )}
              </view>
            )}
          </view>
        </view>
      )}
    </>
  );
}
