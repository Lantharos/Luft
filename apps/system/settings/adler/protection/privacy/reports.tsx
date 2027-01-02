import { feed } from "@lantharos/adler/shell";
import { Dialog, NavTile, openDialog, Section, SelectTile, t, Tiles } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { SystemTile, toggleTile } from "../../shared/controls";
import { confirm } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { CrashReportsState } from "./types";
import { ManagedTile } from "../../shared/managed";
import { policy } from "../../shell/visibility";

interface PrivacyState {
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
  confirm({ title: text("reset-title"), detail: text("reset-description"), confirm: text("reset"), op: "resetReports" });

const allowDeveloper = () =>
  confirm({
    title: t("settings-developer-tools-title"),
    detail: t("settings-developer-tools-warning"),
    confirm: t("settings-protection-turn-on"),
    destructive: false,
    op: "developer",
    data: { on: true },
  });

function crashReports({ reports }: PrivacyState) {
  if (!reports?.available) return [<NavTile icon="bomb" label={text("unavailable")} />];
  const decided = policy()!["crash-reports"].send;
  const label = t("settings-crash-reports");
  return [
    decided ? (
      <ManagedTile icon="send" label={label} value={text(decided)} />
    ) : (
      <SelectTile
        icon="send"
        label={label}
        value={() => reports.choice}
        options={["ask", "always", "never"].map((id) => [id, text(id)] as const)}
        onChange={(choice) => run("reports", { choice })}
      />
    ),
    <NavTile icon="file-text" label={text("contents")} onClick={showContents} />,
    <NavTile icon="refresh-cw" label={t("settings-crash-reports-install")} value={text("reset")} trailing={false} onClick={reset} />,
  ];
}

/** What this computer looks up or sends. */
export function Online() {
  const data = feed<PrivacyState | null>("settings.privacy");
  return (
    <Section title={t("settings-privacy-online")}>
      {() => {
        const state = computer().preview ? null : data();
        return (
          <Tiles fill>
            {[
              toggleTile("luft.online-lookups", "settings-privacy-lookups", "globe"),
              ...(state ? crashReports(state) : []),
              state && state.developer !== null && (
                <SystemTile
                  icon="code"
                  label={t("settings-developer-tools")}
                  detail={t("settings-developer-tools-description")}
                  checked={state.developer}
                  managed={policy()!.developer.tools !== null}
                  op="developer"
                  data={(on) => ({ on })}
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
