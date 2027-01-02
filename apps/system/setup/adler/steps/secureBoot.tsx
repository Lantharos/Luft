import { createSignal, untrack } from "@lantharos/adler";
import { Button, Icon, t } from "@lantharos/kontur";
import { computer, enrollSigningKey } from "../commands.ts";
import { Laptop } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";
import { createTask } from "../sample/app.ts";
import { next } from "../state/flow.ts";
import { report } from "../state/report.ts";
import { BlueScreens, RestartButton } from "./blueScreens.tsx";

/** What the blue screen asks for after the next restart. */
export const [code, setCode] = createSignal("");

/** Finishes what the firmware has to be told before it lets Luft’s boot menu start. */
export function SecureBoot() {
  const getting = createTask(() => enrollSigningKey().then(setCode, report("setup-secure-boot-no-code")));
  if (untrack(computer).trust!.key === "pending" && !untrack(code)) void getting.run();
  return () =>
    code() ? (
      <BlueScreens
        title={t("setup-secure-boot-finish-title")}
        code={code()}
        note={t("setup-enroll-missed")}
        actions={
          <>
            <Button label={t("setup-restart-later")} onClick={next} />
            <RestartButton />
          </>
        }
      />
    ) : (
      <Page
        title={t("setup-secure-boot-finish-title")}
        detail={t("setup-secure-boot-why")}
        actions={
          <>
            <Button label={t("setup-not-now")} disabled={getting.busy} onClick={next} />
            <Button
              primary
              label={t("setup-secure-boot-get-code")}
              busy={getting.busy}
              onClick={() => void getting.run()}
            />
          </>
        }
      >
        <view class="items-center justify-center">
          <view style={{ scale: 1.35 }}>
            <Laptop>
              <view class="size-14 rounded-full items-center justify-center bg-surface" style={{ round: true }}>
                <Icon name="shield-check" size={28} />
              </view>
            </Laptop>
          </view>
        </view>
      </Page>
    );
}
