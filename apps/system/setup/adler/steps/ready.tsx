import { requestClose, untrack } from "@lantharos/adler";
import { AppIcon, Button, colors, t } from "@lantharos/kontur";
import { computer, finishFirstBoot } from "../commands.ts";
import { WALLPAPER } from "../drawings/laptop.tsx";
import { StartMark } from "../drawings/start.tsx";
import { Page } from "../frame.tsx";
import { createTask } from "../sample/app.ts";
import { report } from "../state/report.ts";
import { BlueScreens, RestartButton } from "./blueScreens.tsx";
import { code } from "./secureBoot.tsx";

const APPS = ["rover", "schelf", "settings", "terminal"];

/** The desktop that’s behind this window, and where to begin on it. */
function Begin() {
  const { trust } = untrack(computer);
  const left = trust?.secureBoot === "on" && trust.key !== "enrolled" && trust.keyAvailable;
  const starting = createTask(() => finishFirstBoot().then(requestClose, report("setup-ready-failed")));
  return (
    <Page
      title={t("setup-ready-title")}
      note={left && t("setup-ready-secure-boot-left")}
      actions={
        <Button primary label={t("setup-ready-start")} busy={starting.busy} onClick={() => void starting.run()} />
      }
    >
      <view class="items-center justify-center">
        <view
          class="items-end justify-center overflow-hidden"
          style={{ width: 560, height: 330, radius: 16, boxShadow: { y: 6, blur: 22, color: "#00000040" } }}
        >
          <image class="absolute inset-0 size-full" src={WALLPAPER} fit="cover" />
          <view
            class="w-full items-center justify-center gap-2.5"
            style={{ height: 52, background: { light: "#fbf9f4d8", dark: "#131313b8" } }}
          >
            <view class="size-9 items-center justify-center rounded-row">
              <StartMark size={22} />
              <view class="absolute justify-center" style={{ inset: [-54, -120, null, -120] }}>
                <view
                  class="items-center rounded-full px-4 h-9 text-body font-semibold"
                  style={{ background: colors.accent, color: colors.accentText }}
                >
                  {t("setup-ready-super")}
                </view>
              </view>
            </view>
            {APPS.map((app) => (
              <AppIcon src={`/usr/share/icons/hicolor/scalable/apps/com.lantharos.${app}.svg`} size={34} />
            ))}
          </view>
        </view>
      </view>
    </Page>
  );
}

/** The end of the first start, or the restart that’s left before it. */
export function Ready() {
  const shown = untrack(code);
  if (!shown) return <Begin />;
  return (
    <BlueScreens
      title={t("setup-ready-restart-title")}
      code={shown}
      note={t("setup-enroll-missed")}
      actions={<RestartButton first={finishFirstBoot} />}
    />
  );
}
