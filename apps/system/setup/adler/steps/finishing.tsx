import { createMemo, requestClose, untrack } from "@lantharos/adler";
import { Button, colors, percent, showMessage, t } from "@lantharos/kontur";
import { computer, installer, onBattery } from "../commands.ts";
import { Laptop, Present } from "../drawings/laptop.tsx";
import { Mark } from "../drawings/mark.tsx";
import { Page } from "../frame.tsx";
import { failed, finished, forSomeoneElse, progress, tryAgain } from "../state/install.ts";
import { BlueScreens, RestartButton } from "./blueScreens.tsx";

const { portable, fromWindows } = untrack(computer);

function Copying() {
  const meanwhile = () => {
    if (portable && onBattery()) return t("setup-finishing-plug-in");
    return installer()?.early && t("setup-early-report-short");
  };
  const stage = () => {
    const now = installer()!.stage;
    return t(now === "failed" ? "setup-finishing-failed-title" : `setup-stage-${now}`);
  };
  return (
    <Page title={t("setup-finishing-installing-title")} note={meanwhile}>
      <view
        class="flex-col items-center gap-7"
        accessibility={() => ({
          role: "progress",
          label: stage(),
          value: percent(progress()),
        })}
      >
        <Mark height={196} fraction={progress} />
        <view class="font-semibold tabular-nums" style={{ fontSize: 24, lineHeight: 1.25 }}>
          {() => percent(progress())}
        </view>
      </view>
    </Page>
  );
}

function Installed() {
  const { secureBootCode } = untrack(installer)!;
  const note = fromWindows ? undefined : t("setup-finishing-take-out");
  if (secureBootCode)
    return (
      <BlueScreens
        title={t(forSomeoneElse() ? "setup-secure-boot-finish-title" : "setup-finishing-installed-title")}
        code={secureBootCode}
        note={note}
        actions={<RestartButton />}
      />
    );
  return (
    <Page
      title={t("setup-finishing-installed-title")}
      detail={forSomeoneElse() && t("setup-handover-restart")}
      note={note}
      actions={<RestartButton />}
    >
      <view class="items-center justify-center">
        <view style={{ scale: 1.35 }}>
          {forSomeoneElse() ? (
            <Present />
          ) : (
            <Laptop>
              <Mark height={44} ink="#ffffff" />
            </Laptop>
          )}
        </view>
      </view>
    </Page>
  );
}

function Failed() {
  const { erased, error } = untrack(installer)!;
  return (
    <Page
      title={t("setup-finishing-failed-title")}
      detail={t(erased ? "setup-failed-erased" : "setup-failed-safe")}
      actions={
        <>
          {error && (
            <Button
              label={t("setup-finishing-details")}
              onClick={() => showMessage(t("setup-finishing-details-title"), error)}
            />
          )}
          <Button
            label={t(fromWindows ? "setup-finishing-keep-trying" : "setup-finishing-use-stick")}
            onClick={requestClose}
          />
          <Button primary label={t("setup-finishing-try-again")} onClick={tryAgain} />
        </>
      }
    >
      <view class="items-center justify-center">
        <Mark height={196} ink={colors.danger} fraction={progress} />
      </view>
    </Page>
  );
}

/** Installing, and what’s left to do once it’s done. */
export function Finishing() {
  const standing = createMemo(() => (failed() ? Failed : finished() ? Installed : Copying));
  return () => {
    const View = standing();
    return <View />;
  };
}
