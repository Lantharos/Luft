import { feed } from "@lantharos/adler";
import { Button, Dialog, Group, LinkRow, openDialog, Row, Section, SelectRow, t, ValueRow } from "@luft/kontur";
import { run } from "../shared/bridge";
import { SystemSwitch } from "../shared/controls";
import { confirm } from "../shared/dialogs";
import { computer } from "../shared/system";
import type { CrashReportsState } from "../shared/types";

interface PrivacyState {
  managed: string | null;
  reports: CrashReportsState | null;
  developer: boolean | null;
}

const text = (id: string) => t("settings-crash-reports-" + id);

const showContents = () =>
  openDialog((close) => (
    <Dialog title={text("contents")} size="medium" onClose={close}>
      <view class="flex-col gap-2.5">
        {["program", "failure", "stack", "system", "install"].map((part) => (
          <view class="text-body">{text("holds-" + part)}</view>
        ))}
      </view>
      <view class="text-body text-muted">{text("never-holds")}</view>
    </Dialog>
  ));

const reset = () =>
  confirm({ title: text("reset-title"), detail: text("reset-description"), action: text("reset"), op: "resetReports" });

const allowDeveloper = () =>
  confirm({
    title: t("settings-developer-tools-title"),
    detail: t("settings-developer-tools-warning"),
    action: t("settings-protection-turn-on"),
    destructive: false,
    op: "developer",
    data: { on: true },
  });

function CrashReports({ managed, reports }: PrivacyState) {
  return (
    <Section title={t("settings-crash-reports")}>
      <Group>
        {reports?.available ? (
          <>
            {managed ? (
              <ValueRow label={text("send")} detail={t("ui-row-managed")} value={text(managed)} />
            ) : (
              <SelectRow
                label={text("send")}
                current={() => reports.choice}
                options={(["ask", "always", "never"] as const).map((id) => [id, text(id)] as const)}
                choose={(choice) => run("reports", { choice })}
              />
            )}
            <LinkRow label={text("contents")} onClick={showContents} />
            <Row label={text("install")}>
              <Button label={text("reset")} onClick={reset} />
            </Row>
          </>
        ) : (
          <Row label={text("unavailable")} />
        )}
      </Group>
    </Section>
  );
}

export function Reports() {
  const data = feed<PrivacyState | null>("settings.privacy");
  return () => {
    const state = data();
    if (computer().preview || !state) return null;
    return (
      <>
        <CrashReports {...state} />
        {state.developer !== null && (
          <Group>
            <SystemSwitch
              label={t("settings-developer-tools")}
              detail={t("settings-developer-tools-description")}
              checked={state.developer}
              op="developer"
              data={(on) => ({ on })}
              ask={allowDeveloper}
            />
          </Group>
        )}
      </>
    );
  };
}
