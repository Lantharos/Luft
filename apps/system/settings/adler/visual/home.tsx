import { createSignal, feed, type Child } from "@lantharos/adler";
import { Icon, colors, t } from "@luft/porcelain";
import { appearanceStyle } from "../appearance";
import { toggle } from "../controls";
import type { Destination } from "../pages";
import { computer, navigation } from "../sections/shared";
import { about } from "../system/diagnostics";
import { Desktop } from "./desktop";

export function Home({
  open,
  visible,
  destination,
}: {
  open: (id: Destination) => void;
  visible: (id: Destination) => boolean;
  destination: (id: Destination) => Child;
}) {
  const { name, os, user, login, storage } = computer();
  const username = feed<string>("settings.name");
  const [narrow, resize] = createSignal(false);
  const machine = () => about()?.deviceName || name;
  return (
    <view class="flex-col" onLayout={(w) => resize(w < 530)}>
      <view class="gap-5 mb-4" style={() => ({ direction: narrow() ? "column" : "row" })}>
        {visible("wallpaper") && (
          <view class="h-[190px]" style={() => ({ width: narrow() ? "100%" : 0, grow: narrow() ? 0 : 1.16 })}>
            <Desktop open={() => open("wallpaper")} />
          </view>
        )}
        {visible("system") && (
          <view
            class="flex-col justify-center rounded-[14px] px-3 py-3 hover:bg-hover"
            style={() => ({ width: narrow() ? "100%" : 0, grow: narrow() ? 0 : 1 })}
            onClick={() => open("system")}
            accessibility={{ role: "button", label: t("settings-page-system") }}
          >
            <view class="items-center gap-3">
              <view class="grow min-w-0 text-[24px] font-semibold truncate">{machine}</view>
              <Icon name="chevron-right" color={colors.muted} size={16} />
            </view>
            <view class="text-muted text-[15px] mt-1 truncate">{os}</view>
            {storage && (
              <view class="flex-col gap-2 mt-5">
                <view class="h-[7px] rounded-full bg-selected overflow-hidden">
                  <view class="bg-text rounded-full" style={{ width: `${storage.used * 100}%` }} />
                </view>
                <view class="text-muted text-sm gap-1">
                  <view>{t("settings-home-free", { free: storage.free })}</view>
                  <view>{t("settings-home-total", { total: storage.size })}</view>
                </view>
              </view>
            )}
          </view>
        )}
      </view>
      <view class="flex-col px-2">
        {visible("appearance") && appearanceStyle()}
        {visible("display") && toggle("night.enabled", "settings-display-night-light")}
        {visible("sounds") && toggle("notifications.show-banners", "settings-home-do-not-disturb", false, true)}
      </view>
      <view class="bg-line h-px mx-2 my-3" />
      <view style={() => ({ direction: narrow() ? "column" : "row", gap: narrow() ? 0 : 32 })}>
        <view class="flex-col grow" style={() => ({ width: narrow() ? "100%" : 0 })}>
          {() => visible("accounts") && navigation(username() || user, "user-round", () => open("accounts"), login)}
          {destination("apps")}
        </view>
        <view class="flex-col grow" style={() => ({ width: narrow() ? "100%" : 0 })}>
          {destination("appearance")}
          {destination("gust")}
        </view>
      </view>
    </view>
  );
}
