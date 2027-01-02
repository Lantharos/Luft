import { formats, NavTile, Section, Select, t, Tiles } from "@lantharos/kontur";
import { amount, change, read, toggleTile } from "../../shared/controls";
import { confirm } from "../../shared/dialogs";
import { computer } from "../../shared/system";

const FOREVER = -1;
const days = (count: number) =>
  count === FOREVER
    ? t("settings-privacy-keep-forever")
    : new Intl.NumberFormat(formats(), { style: "unit", unit: "day", unitDisplay: "long" }).format(count);

const age = () => read<number>("privacy.recent-files-max-age");

const clear = () =>
  confirm({
    title: t("settings-privacy-clear-title"),
    detail: t("settings-privacy-clear-description"),
    confirm: t("settings-privacy-clear"),
    op: "clearHistory",
  });

const keep = () => (
  <Select
    label={t("settings-privacy-keep-history")}
    value={age}
    options={[...new Set([1, 7, 30, FOREVER, age()])].map((count) => [count, days(count)] as const)}
    onChange={(next) => change({ "privacy.recent-files-max-age": next })}
  />
);

/** What’s remembered about files, and what’s cleaned up once it’s old. */
export function Files() {
  return (
    <>
      <Section title={t("settings-privacy-file-history")}>
        <Tiles>
          {toggleTile("privacy.remember-recent-files", "settings-privacy-remember-files", "history", { extra: keep })}
          {!computer().preview && (
            <NavTile
              icon="eraser"
              label={t("settings-privacy-clear-history-open")}
              trailing={false}
              onClick={clear}
            />
          )}
        </Tiles>
      </Section>
      <Section
        title={t("settings-privacy-cleanup")}
        action={
          <view class="items-center gap-1">
            <view class="text-body text-muted">{t("settings-privacy-delete-after")}</view>
            {amount("privacy.old-files-age", t("settings-privacy-delete-after"), { min: 1, max: 365, format: days })}
          </view>
        }
      >
        <Tiles columns={3} narrowest={150}>
          {toggleTile("privacy.remove-old-trash-files", "settings-privacy-empty-trash", "trash", { tall: true })}
          {toggleTile("privacy.remove-old-temp-files", "settings-privacy-delete-temp", "file-box", { tall: true })}
          {toggleTile("housekeeping.remove-old-screenshots", "settings-privacy-delete-screenshots", "crop", {
            tall: true,
          })}
        </Tiles>
      </Section>
    </>
  );
}
