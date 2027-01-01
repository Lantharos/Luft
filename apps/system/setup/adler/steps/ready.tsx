import { requestClose } from "@lantharos/adler";
import { AppIcon, Button, colors, t } from "@luft/kontur";
import { WALLPAPER } from "../drawings/laptop.tsx";
import { Mark } from "../drawings/mark.tsx";
import { Page } from "../frame.tsx";

const APPS = ["rover", "schelf", "settings", "terminal"];

/** The desktop that’s behind this window, and where to begin on it. */
export function Ready() {
  return (
    <Page
      title={t("setup-ready-title")}
      actions={<Button primary label={t("setup-ready-start")} onClick={requestClose} />}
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
            <view class="size-9 items-center justify-center rounded-row" style={{ background: colors.accent }}>
              <Mark height={22} ink={colors.accentText} />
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
