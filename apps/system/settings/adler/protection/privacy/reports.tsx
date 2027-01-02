import { Dialog, NavTile, openDialog, Section, SelectTile, t, Tiles } from "@lantharos/kontur";
import {
  chooseCrashReports,
  crashReports,
  developerTools,
  policy,
  resetCrashReports,
  setDeveloperTools,
  type CrashReportsState,
} from "../../commands";
import { SystemTile, toggleTile } from "../../shared/controls";
import { confirm } from "../../shared/dialogs";
import { ManagedTile } from "../../shared/managed";

const choices = ["ask", "always", "never"] as const;

const showContents = () =>
  openDialog((close) => (
    <Dialog title={t("settings-crash-reports-contents")} size="medium" onClose={close}>
      <view class="flex-col gap-2.5">
        {(["program", "failure", "stack", "system", "install"] as const).map((part) => (
          <view class="text-body">{t(`settings-crash-reports-holds-${part}`)}</view>
        ))}
      </view>
      <view class="text-body text-muted">{t("settings-crash-reports-never-holds")}</view>
    </Dialog>
  ));

const reset = () =>
  confirm({
    title: t("settings-crash-reports-reset-title"),
    detail: t("settings-crash-reports-reset-description"),
    confirm: t("settings-crash-reports-reset"),
    onConfirm: resetCrashReports,
  });

const allowDeveloper = () =>
  confirm({
    title: t("settings-developer-tools-title"),
    detail: t("settings-developer-tools-warning"),
    confirm: t("settings-protection-turn-on"),
    destructive: false,
    onConfirm: () => setDeveloperTools(true),
  });

function crashReportTiles(reports: CrashReportsState | null) {
  if (!reports?.available) return [<NavTile icon="bomb" label={t("settings-crash-reports-unavailable")} />];
  const decided = policy()["crash-reports"].send;
  const label = t("settings-crash-reports");
  return [
    decided ? (
      <ManagedTile icon="send" label={label} value={t(`settings-crash-reports-${decided}`)} />
    ) : (
      <SelectTile
        icon="send"
        label={label}
        value={() => reports.choice}
        options={choices.map((id) => [id, t(`settings-crash-reports-${id}`)] as const)}
        onChange={(next) => void chooseCrashReports(next)}
      />
    ),
    <NavTile icon="file-text" label={t("settings-crash-reports-contents")} onClick={showContents} />,
    <NavTile
      icon="refresh-cw"
      label={t("settings-crash-reports-install")}
      value={t("settings-crash-reports-reset")}
      trailing={false}
      onClick={reset}
    />,
  ];
}

/** What this computer looks up or sends. */
export function Online() {
  return (
    <Section title={t("settings-privacy-online")}>
      {() => {
        const reports = crashReports();
        const tools = developerTools();
        return (
          <Tiles fill>
            {[
              toggleTile("luft.online-lookups", "settings-privacy-lookups", "globe"),
              ...(reports === undefined ? [] : crashReportTiles(reports)),
              tools != null && (
                <SystemTile
                  icon="code"
                  label={t("settings-developer-tools")}
                  detail={t("settings-developer-tools-description")}
                  checked={tools}
                  managed={policy().developer.tools !== null}
                  change={setDeveloperTools}
                  ask={allowDeveloper}
                />
              ),
            ]}
          </Tiles>
        );
      }}
    </Section>
  );
}
