import { formats, Group, Row, Section, SelectRow, t } from "@luft/kontur";
import { adjust, change, read, toggle } from "../shared/controls";
import { confirm } from "../shared/dialogs";
import { computer } from "../shared/system";

const FOREVER = -1;
const days = (count: number) =>
  count === FOREVER
    ? t("settings-privacy-keep-forever")
    : new Intl.NumberFormat(formats, { style: "unit", unit: "day", unitDisplay: "long" }).format(count);

const age = () => read<number>("privacy.recent-files-max-age");

const clear = () =>
  confirm({
    title: t("settings-privacy-clear-title"),
    detail: t("settings-privacy-clear-description"),
    action: t("settings-privacy-clear"),
    op: "clearHistory",
  });

export function FileHistory() {
  return (
    <Section title={t("settings-privacy-file-history")}>
      <Group>
        {toggle("privacy.remember-recent-files", "settings-privacy-remember-files")}
        {() =>
          read("privacy.remember-recent-files") && (
            <SelectRow
              label={t("settings-privacy-keep-history")}
              current={age}
              options={[...new Set([1, 7, 30, FOREVER, age()])].map((count) => [count, days(count)] as const)}
              choose={(next) => change({ "privacy.recent-files-max-age": next })}
            />
          )
        }
        {!computer().preview && <Row label={t("settings-privacy-clear-history-open")} onClick={clear} />}
      </Group>
    </Section>
  );
}

export function Cleanup() {
  return (
    <Section title={t("settings-privacy-cleanup")}>
      <Group>
        {toggle("privacy.remove-old-trash-files", "settings-privacy-empty-trash")}
        {toggle("privacy.remove-old-temp-files", "settings-privacy-delete-temp")}
        {toggle("housekeeping.remove-old-screenshots", "settings-privacy-delete-screenshots")}
        {adjust("privacy.old-files-age", "settings-privacy-delete-after", { min: 1, max: 365, format: days })}
      </Group>
    </Section>
  );
}
