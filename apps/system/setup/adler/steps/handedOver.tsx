import { Button, t } from "@lantharos/kontur";
import { untrack } from "@lantharos/adler";
import { computer, leaveToOwner, shutDown } from "../commands.ts";
import { Present } from "../drawings/laptop.tsx";
import { Page } from "../frame.tsx";
import { createTask } from "../sample/app.ts";
import { report } from "../state/report.ts";

/** Where installing for someone else ends. */
export function HandedOver() {
  const { trust } = untrack(computer);
  const leaving = createTask(() => leaveToOwner().then(() => true));
  const turningOff = createTask(() => shutDown().catch(report("setup-shut-down-failed")));
  void leaving.run();
  return (
    <Page
      title={() => t(leaving.error() ? "setup-handed-over-failed" : "setup-handed-over-title")}
      detail={() => leaving.error() || t("setup-handed-over-detail")}
      note={trust?.secureBoot === "on" && trust.key === "enrolled" && t("setup-handed-over-secure-boot")}
      actions={() =>
        leaving.error() ? (
          <Button primary label={t("setup-try-again")} onClick={() => void leaving.run()} />
        ) : (
          <Button
            primary
            label={t("setup-shut-down")}
            busy={() => leaving.busy() || turningOff.busy()}
            onClick={() => void turningOff.run()}
          />
        )
      }
    >
      <view class="items-center justify-center">
        <view style={{ scale: 1.35 }}>
          <Present />
        </view>
      </view>
    </Page>
  );
}
